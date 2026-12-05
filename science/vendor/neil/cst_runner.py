"""CST Studio Suite 2025 自动化执行器（基于 cst.interface）。

封装了在本机实测验证过的连接/建模/求解/导出模式。
所有几何创建走 model3d.add_to_history(VBA 字符串) + full_history_rebuild()，
因为 model3d 的 Solid/Port/Boundary 对象只暴露 Get 查询方法，创建一律用 history VBA 命令。

依赖：必须用 CST 自带 Python（D:\\...\\AMD64\\python\\Scripts\\python.exe, 3.9.15）。
参考：references/cst-interface-guide.md（VBA 命令语法来源与本机验证记录）。

典型用法::

    from cst_runner import CSTRunner
    r = CSTRunner()
    r.new_project(r"D:/CST_Projects/demo")
    r.add_brick("wall", (-2,-1,0), (2,1,4), material="PEC")
    r.set_background_vacuum()
    r.set_boundary(sides="all_open")
    r.set_frequency_range(23.7, 26.4)
    r.add_waveguide_port(1, (-4.3,-2.15,-5), (4.3,2.15,-5), orientation="zmin", modes=2)
    r.add_standard_monitors([25.0, 23.8, 26.2])   # 场可视化硬约定：远场+E场+H场(含表面电流)
    ok = r.run_time_domain_solver()
    r.export_result("1D Results\\S-Parameters\\S1,1", r.export_dir / "s11.txt")
    tree = r.list_3d_results()                    # 拿 3D 场结果真名（带 [N] 运行号后缀）
    # 例: tree["2D/3D Results"]["E-Field"] -> ["e-field (f=25) [1]", ...]
    r.export_field_ascii("2D/3D Results\\E-Field\\e-field (f=25) [1]",
                         r.export_dir / "efield_cloud_1mm.txt", step_mm=1.0)
    r.save()
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Sequence, Tuple

from cst import interface

# CST 默认单位：Length=mm, Frequency=GHz（新建 MWS 工程即如此），建模坐标直接用 mm。
COMPONENT = "component1"


def _fmt_pt(p: Sequence[float]) -> str:
    """把 (x,y,z) 格式化成 VBA 参数 '(x, y, z)'。"""
    return "({0}, {1}, {2})".format(*p)


class CSTRunner:
    """CST 自动化的高层封装。所有方法返回 self 以便链式调用（除非另有返回值）。"""

    def __init__(self):
        self.de = None          # DesignEnvironment
        self.project = None     # Project
        self.m = None           # model3d
        self.project_dir: Path | None = None
        self.export_dir: Path | None = None

    # ------------------------------------------------------------------ 连接
    def new_project(self, project_dir: str | os.PathLike) -> "CSTRunner":
        """新建一个 MWS（高频）工程。project_dir 为存盘目录（不存在则创建）。"""
        self.project_dir = Path(project_dir)
        self.project_dir.mkdir(parents=True, exist_ok=True)
        self.export_dir = self.project_dir / "Export"
        self.export_dir.mkdir(exist_ok=True)
        self.de = interface.DesignEnvironment.new()
        self.project = self.de.new_mws()
        self.m = self.project.model3d
        return self

    def connect_existing(self) -> "CSTRunner":
        """连接到已在运行的 CST 实例（复用，不新开）。若无实例则抛错。"""
        self.de = interface.DesignEnvironment.connect_to_any()
        self.project = self.de.active_project
        self.m = self.project.model3d
        self.project_dir = Path(self.m.GetProjectPath())
        self.export_dir = self.project_dir / "Export"
        return self

    @property
    def cst_path(self) -> str:
        return self.m.GetProjectPath()

    # ------------------------------------------------------------------ 历史
    def add_history(self, header: str, vba_code: str, rebuild: bool = False) -> "CSTRunner":
        """追加一段 VBA 命令到建模历史。

        build=False 时只追加不重建（连续建模时省时），全部加完再调 rebuild()。
        """
        self.m.add_to_history(header, vba_code)
        if rebuild:
            self.m.full_history_rebuild()
        return self

    def rebuild(self) -> "CSTRunner":
        """触发完整历史重建，让所有几何/设置真正生效。"""
        self.m.full_history_rebuild()
        return self

    # ------------------------------------------------------------------ 建模
    def add_brick(
        self,
        name: str,
        p_min: Tuple[float, float, float],
        p_max: Tuple[float, float, float],
        material: str = "PEC",
        component: str = COMPONENT,
        rebuild: bool = False,
    ) -> "CSTRunner":
        """建一个轴对齐长方体（brick）。坐标单位 mm。"""
        vba = (
            "With Brick\n"
            f" .Reset\n"
            f" .Name (\"{name}\")\n"
            f" .Component (\"{component}\")\n"
            f" .Material (\"{material}\")\n"
            f" .Xrange ({p_min[0]}, {p_max[0]})\n"
            f" .Yrange ({p_min[1]}, {p_max[1]})\n"
            f" .Zrange ({p_min[2]}, {p_max[2]})\n"
            f" .Create\n"
            "End With"
        )
        return self.add_history(f"Add brick {name}", vba, rebuild=rebuild)

    def add_cylinder(
        self,
        name: str,
        center: Tuple[float, float, float],
        radius: float,
        height: float,
        axis: str = "z",
        material: str = "PEC",
        component: str = COMPONENT,
        rebuild: bool = False,
    ) -> "CSTRunner":
        """建一个圆柱。axis ∈ {'x','y','z'}。
        ⚠️ CST 2025 关键：圆柱中心必须用 Xcenter/Ycenter/Zcenter 设置，
        Xrange/Yrange/Zrange 只定义"沿轴方向的范围"（仅轴方向那个有效）。
        旧写法用 Xrange(cx,cx) 会被忽略，圆柱建在原点！"""
        cx, cy, cz = center
        # 沿轴方向的范围（仅轴方向那个 range 有效，其余被忽略，靠 *center 定位）
        if axis == "z":
            axrange = f"({cz}, {cz + height})"  # Zrange 有效
        elif axis == "y":
            axrange = f"({cy}, {cy + height})"  # Yrange 有效
        else:  # x
            axrange = f"({cx}, {cx + height})"  # Xrange 有效
        vba = (
            "With Cylinder\n"
            f" .Reset\n"
            f" .Name (\"{name}\")\n"
            f" .Component (\"{component}\")\n"
            f" .Material (\"{material}\")\n"
            f" .OuterRadius ({radius})\n"
            f" .InnerRadius (0)\n"
            f" .Xcenter ({cx})\n"
            f" .Ycenter ({cy})\n"
            f" .Zcenter ({cz})\n"
            + (f" .Zrange {axrange}\n" if axis == "z" else
               f" .Yrange {axrange}\n" if axis == "y" else
               f" .Xrange {axrange}\n")
            + f" .Axis (\"{axis}\")\n"
            f" .Segments (0)\n"
            f" .Create\n"
            "End With"
        )
        return self.add_history(f"Add cylinder {name}", vba, rebuild=rebuild)

    def add_polygon_extrude(
        self,
        name: str,
        points: Sequence[Tuple[float, float, float]],
        thickness: float,
        material: str = "PEC",
        component: str = COMPONENT,
        rebuild: bool = False,
    ) -> "CSTRunner":
        """任意多边形金属/介质体：Polygon3D 闭合折线 + ExtrudeCurve 沿法向拉伸（实测）。

        points 为 3D 点列（mm），首尾自动闭合（首点重复亦可）；
        圆弧边用 ~13 段折线逼近即可（视觉与电气精度均够用）。
        thickness 为拉伸厚度（mm），负值向法向反侧拉伸。
        ⚠️ 镜像对称的两个多边形（如左右偶极子臂）同点序下法向相反，
           第二个的 thickness 符号要翻转才能对称拉伸。
        ⚠️ 曲线+拉伸必须批量追加、最后一次 rebuild()：中途 rebuild 会全量重放
           历史，ExtrudeCurve 二次消费曲线导致 DE 崩溃（本机实测）。
        """
        curve, poly = f"{name}_curve", f"{name}_poly"
        lines = [
            f'Curve.NewCurve "{curve}"',
            "With Polygon3D",
            " .Reset",
            f' .Name ("{poly}")',
            f' .Curve ("{curve}")',
        ]
        for x, y, z in points:
            lines.append(' .Point ("%.6f", "%.6f", "%.6f")' % (x, y, z))
        lines += [" .Create", "End With"]
        self.add_history(f"Add polygon {name}", "\n".join(lines))
        vba = (
            "With ExtrudeCurve\n"
            " .Reset\n"
            f' .Name ("{name}")\n'
            f' .Component ("{component}")\n'
            f' .Material ("{material}")\n'
            f' .Thickness ("{thickness}")\n'
            ' .Twistangle ("0.0")\n'
            ' .Taperangle ("0.0")\n'
            f' .Curve ("{curve}:{poly}")\n'
            " .Create\n"
            "End With"
        )
        return self.add_history(f"Extrude polygon {name}", vba, rebuild=rebuild)

    def subtract(self, tool: str, target: str, component: str = COMPONENT) -> "CSTRunner":
        """从 target 中减去 tool（target = target - tool）。二者均用裸名字，自动加组件前缀。"""
        vba = f'Solid.Subtract ("{component}:{target}", "{component}:{tool}")'
        return self.add_history(f"Subtract {tool} from {target}", vba)

    def add_shapes(self, a: str, b: str, component: str = COMPONENT) -> "CSTRunner":
        """合并 a 与 b（结果存于 a，b 被删）。"""
        vba = f'Solid.Add ("{component}:{a}", "{component}:{b}")'
        return self.add_history(f"Add {b} into {a}", vba)

    def shape_exists(self, name: str, component: str = COMPONENT) -> bool:
        """查询某几何体是否存在（注意要带组件前缀）。"""
        return self.m.Solid.DoesExist(f"{component}:{name}")

    def num_shapes(self) -> int:
        return self.m.Solid.GetNumberOfShapes()

    # ------------------------------------------------------------------ 物理设置
    def set_background_vacuum(self, spacing=None, **sides) -> "CSTRunner":
        """背景材料设为真空（Type=normal, Epsilon=Mu=1）。

        spacing: 统一各方向延伸量(mm)。或用 sides 指定各方向:
            set_background_vacuum(x=5, y=5, zmin=0, zmax=10)
        天线辐射四周/上方需 >0 的 spacing 让 open 边界远离结构。
        波导馈电的 zmin(端口侧)通常设 0(端口贴底)。"""
        if spacing is not None:
            s = {k: spacing for k in ('xmin','xmax','ymin','ymax','zmin','zmax')}
        else:
            s = {'xmin':0,'xmax':0,'ymin':0,'ymax':0,'zmin':0,'zmax':0}
            s.update(sides)
        vba = (
            "With Background\n"
            " .Reset\n"
            " .Type (\"normal\")\n"
            " .Epsilon (1.0)\n"
            " .Mu (1.0)\n"
            f" .XminSpace ({s['xmin']})\n .XmaxSpace ({s['xmax']})\n"
            f" .YminSpace ({s['ymin']})\n .YmaxSpace ({s['ymax']})\n"
            f" .ZminSpace ({s['zmin']})\n .ZmaxSpace ({s['zmax']})\n"
            "End With"
        )
        return self.add_history("Background vacuum", vba)

    def set_boundary(
        self,
        xmin="open", xmax="open",
        ymin="open", ymax="open",
        zmin="electric", zmax="open",
    ) -> "CSTRunner":
        """设置六面边界。可选值: open / expanded open / electric / magnetic / periodic / conducting wall。
        天线辐射典型: 四周 open, 底面 electric(接地)。HF 默认六面全 electric。"""
        vba = (
            "With Boundary\n"
            f" .Xmin (\"{xmin}\")\n .Xmax (\"{xmax}\")\n"
            f" .Ymin (\"{ymin}\")\n .Ymax (\"{ymax}\")\n"
            f" .Zmin (\"{zmin}\")\n .Zmax (\"{zmax}\")\n"
            "End With"
        )
        return self.add_history("Boundary conditions", vba)

    def set_frequency_range(self, fmin_ghz: float, fmax_ghz: float) -> "CSTRunner":
        vba = (
            "With Solver\n"
            " .Reset\n"
            f" .FrequencyRange ({fmin_ghz}, {fmax_ghz})\n"
            "End With"
        )
        return self.add_history("Frequency range", vba)

    def set_mesh_cells_per_wavelength(self, cells: int = 10, min_lines: int = 10) -> "CSTRunner":
        """⚠️ 2026-08-28 实测：本方法无效（保留只为兼容旧调用）。

        `With Mesh / .LinesPerWavelength` 经 add_to_history 在 CST 2025 COM 自动化通道
        **静默失效**（进历史不报错，Mesh.Update 后单元数不变；十三轮探针实锤，
        详见 cst-em-sim SKILL.md 坑 2）。裸语句/带引号/带括号/MinimumStepNumber/
        AddAutomeshFixpoint 全部同样无效。

        网格密度唯一可控通道 = 求解频率范围 Fmax（λ@Fmax 驱动自动网格）：
        - 加密 -> set_frequency_range(fmin, 更高的 fmax)，S 参数取关心子段即可
        - 缩规模 -> 压低 Fmax（单元数 ~ (fmax_new/fmax_old)^3）
        验证密度档位用 update_mesh() 返回的单元数，不要信设置命令。"""
        vba = (
            "With Mesh\n"
            f" .LinesPerWavelength \"{cells}\"\n"
            f" .MinimumLineNumber \"{min_lines}\"\n"
            "End With"
        )
        try:
            self.add_history("Mesh lines-per-wavelength", vba)
        except RuntimeError as e:
            print(f"    [提示] 网格精度设置被 CST 拒绝({str(e)[:50]}), 使用默认网格")
        print(f"    [警告] set_mesh_cells_per_wavelength 在 CST 2025 自动化通道无效, "
              f"请用 set_frequency_range 的 Fmax 控制密度 (SKILL.md 坑 2)")
        return self

    # ------------------------------------------------------------------ 端口与监视器
    def add_waveguide_port(
        self,
        port_number: int,
        p_min: Tuple[float, float, float],
        p_max: Tuple[float, float, float],
        orientation: str = "zmin",
        modes: int = 2,
        port_on_bound: bool = True,
        component: str = COMPONENT,
    ) -> "CSTRunner":
        """建波导端口。port_number 端口号(从1起)；p_min/p_max 端口矩形角点(mm)；
        orientation 端口朝向 {xmin,xmax,ymin,ymax,zmin,zmax}；modes 模式数(WR-34 取2)。
        port_on_bound: 端口是否吸附到边界(True, 推荐——求解器要求端口贴边)。"""
        # orientation 决定哪个坐标是端口平面法向（取 p_min 的那个轴的值，两端相等）
        pob = "True" if port_on_bound else "False"
        vba = (
            "With Port\n"
            " .Reset\n"
            f" .PortNumber ({port_number})\n"
            f" .NumberOfModes ({modes})\n"
            " .AdjustPolarization (False)\n"
            " .PolarizationAngle (0.0)\n"
            " .Coordinates (\"Free\")\n"
            f" .Orientation (\"{orientation}\")\n"
            f" .PortOnBound ({pob})\n"
            " .ClipPickedPortToBound (False)\n"
            f" .Xrange ({p_min[0]}, {p_max[0]})\n"
            f" .Yrange ({p_min[1]}, {p_max[1]})\n"
            f" .Zrange ({p_min[2]}, {p_max[2]})\n"
            " .Create\n"
            "End With"
        )
        return self.add_history(f"Waveguide port {port_number}", vba)

    def add_farfield_monitor(self, name: str, freq_ghz: float) -> "CSTRunner":
        """加远场监视器（在该频率生成远场方向图结果）。"""
        vba = (
            "With Monitor\n"
            " .Reset\n"
            f" .Name (\"{name}\")\n"
            " .FieldType (\"Farfield\")\n"
            " .Domain (\"Frequency\")\n"
            f" .Frequency ({freq_ghz})\n"
            " .Create\n"
            "End With"
        )
        return self.add_history(f"Farfield monitor {name}@{freq_ghz}GHz", vba)

    # -------- 场监视器套件（2026-09-02 硬约定：仿真必须保留 2D/3D 场分析图） --------
    # FieldType 合法值（官方文档 VBA_3D/special_vbamonitors_monitor_object.htm）：
    #   Efield / Hfield / Powerflow / Current / Powerloss / Eenergy / Farfield
    # ⚠️ Hfield 结果同时含磁场与表面电流（CST 由切向 H 导出表面电流）——
    #   要看金属表面电流分布，加 Hfield 监视器即可，没有单独的 "SurfaceCurrent" 类型。

    def add_field_monitor(
        self,
        name: str,
        freq_ghz: float,
        field_type: str = "Efield",
        dimension: str = "Volume",
    ) -> "CSTRunner":
        """加体场监视器（Efield/Hfield/Powerflow/Current/Powerloss/Eenergy）。

        ⚠️ 必须在求解前定义，求解后不可追加（CST 限制——忘加监视器 = 该批无场图，只能重跑）。
        dimension: Volume=体分布（默认，出 2D 切面/3D 分布图的原料）；
                   Surface/Line 按需（谐振腔壁、沿轴线）。
        命名建议带频率（如 "e-field (f=2.45)"），结果树路径可预测。
        实测来源：With 块 / 裸语句两种写法等价。"""
        vba = (
            "With Monitor\n"
            " .Reset\n"
            f" .Name (\"{name}\")\n"
            f" .Dimension (\"{dimension}\")\n"
            " .Domain (\"Frequency\")\n"
            f" .FieldType (\"{field_type}\")\n"
            f" .Frequency ({freq_ghz})\n"
            " .Create\n"
            "End With"
        )
        return self.add_history(f"Field monitor {name}({field_type})@{freq_ghz}GHz", vba)

    def add_standard_monitors(
        self,
        freqs_ghz: Sequence[float],
        kinds: Sequence[str] = ("farfield", "efield", "hfield"),
    ) -> "CSTRunner":
        """一键标准监视器套件（场可视化硬约定的缺省实现）。

        freqs_ghz: 关心频点列表（典型 = 中心频点 + 带边/谐振点，≤3 个为宜——
                   每个频点每个 kind 都会存一整份场数据，多了工程膨胀）。
        kinds:
            farfield = 远场方向图（原有能力）
            efield   = E 场体分布（2D 切面 + 3D 分布 + 击穿/热点分析的原料）
            hfield   = H 场体分布 + 表面电流（看金属表面电流走向）
            powerflow= 坡印廷矢量（可选：看功率流向，HPM/馈电链路推荐）
        监视器名按 CST 惯例 "e-field (f=2.45)" 命名，结果树路径可预测。"""
        for f in freqs_ghz:
            fs = f"{f:g}"
            for kind in kinds:
                if kind == "farfield":
                    self.add_farfield_monitor(f"farfield (f={fs})", f)
                elif kind == "efield":
                    self.add_field_monitor(f"e-field (f={fs})", f, "Efield")
                elif kind == "hfield":
                    self.add_field_monitor(f"h-field (f={fs})", f, "Hfield")
                elif kind == "powerflow":
                    self.add_field_monitor(f"powerflow (f={fs})", f, "Powerflow")
                else:
                    raise ValueError(f"未知监视器类型 {kind}（合法: farfield/efield/hfield/powerflow）")
        return self

    def list_3d_results(self) -> dict:
        """枚举求解后 '2D/3D Results' 与 'Farfields' 结果树的真实名称（导出前必查）。

        返回 {根: {组名: [叶子名...]}}，导出用全路径 = 根\\\\组名\\\\叶子名。
        ⚠️ 叶子名带运行号后缀（如 'e-field (f=11.424) [1]'），**必须枚举拿真名**，
        不要硬拼——后缀号随求解次数递增（实测路线）。
        ⚠️ cst.results.ProjectFile.get_tree_items 只支持 '0D/1D' 过滤器（2026-09-02
        实测报错），3D 树枚举只能走本方法的 ResultTree 遍历。"""
        rt = self.m.ResultTree
        try:
            rt.RefreshView()
        except Exception:
            pass

        def children(parent):
            out, child = [], rt.GetFirstChildName(parent)
            while child:
                out.append(child)
                child = rt.GetNextItemName(child)
            return out

        res = {}
        for root in ("2D/3D Results", "Farfields"):
            groups = children(root)
            res[root] = {g: children(g) for g in groups}
        return res

    def export_field_ascii(
        self,
        tree_item: str,
        out_file: str | os.PathLike,
        step_mm: float,
        timeout_s: int = 600,
    ) -> bool:
        """3D 场监视器结果 → ASCII 点云（实测路线，quiet 模式可导）。

        tree_item: '2D/3D Results\\\\E-Field\\\\e-field (f=11.424) [1]'——先 list_3d_results() 拿真名。
        step_mm: 采样步宽(mm)。⚠️ 必填——**缺 .Step 是导出零数据的根因**
            （v1→v4 排障实锤：文件只有表头 2 行；天线全域 1mm、转接段 0.25mm 实测可用）。
        输出 9 列定宽: x y z ExRe ExIm EyRe EyIm EzRe EzIm（mm/V/m；H 场为 Hx/Hy/Hz）。
        走 _execute_vba_code 的 Sub Main 原子块（坑13 同款），不走 history；
        3D 场数据走结果树不走绘图引擎，**quiet 模式可导**（与坑14 远场 plot 类不同）。
        大点云（数十万~百万行）写入需数十秒：内部轮询文件尺寸写稳后返回；
        返回 False = 超时/只有表头零数据。
        点云→2D/3D 场图：matplotlib 切片剖面/热图/直方图三件套。"""
        import time as _t
        out_path = Path(out_file)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        if out_path.exists():
            out_path.unlink()
        vba = (
            "Sub Main()\n"
            f'SelectTreeItem "{tree_item}"\n'
            "With ASCIIExport\n"
            " .Reset\n"
            f" .FileName (\"{out_path.as_posix()}\")\n"
            " .Mode (\"FixedWidth\")\n"
            f" .Step ({step_mm})\n"
            " .SetFileType (\"ascii\")\n"
            " .ExportCoordinatesInMeter (\"False\")\n"
            " .Execute\n"
            "End With\n"
            "End Sub"
        )
        try:
            self.m._execute_vba_code(vba)
        except RuntimeError as e:
            print(f"    [场导出] VBA 失败: {str(e)[:200]}")
            return False
        t0 = _t.time()
        while _t.time() - t0 < timeout_s:
            _t.sleep(5)
            if out_path.exists():
                sz = out_path.stat().st_size
                _t.sleep(5)
                if out_path.stat().st_size == sz:  # 尺寸写稳
                    nlines = sum(
                        buf.count(b"\n") for buf in open(out_path, "rb")
                    )
                    if nlines <= 2:  # 表头+分隔线 = 零数据
                        print(f"    [场导出] 只有表头{nlines}行 = 零数据（查监视器名/树路径）")
                        return False
                    print(f"    [场导出] {nlines - 2} 数据行 -> {out_path.name}")
                    return True
        print(f"    [场导出] 超时 {timeout_s}s 无产出")
        return False

    # ------------------------------------------------------------------ 求解
    def update_mesh(self) -> int:
        """生成/更新六面体网格（求解前必须）。返回网格单元数。"""
        self.m.add_to_history("Update mesh", "Mesh.Update")
        self.m.full_history_rebuild()
        return self.m.Mesh.GetNumberOfMeshCells()

    def run_time_domain_solver(self, accuracy_db: float = -30, timeout: int = 480) -> int:
        """启动时域求解器并阻塞等待完成。返回 1=完成, 0=失败/超时。

        ⚠️ 关键经验(2026-07-25 本机实测, 极重要, 已纠正旧文档):
           1. 求解前必须 Mesh.Update 生成网格, 否则报错。
           2. **必须用同步的 run_solver() 而非异步的 start_solver()**。
              start_solver() 在求解器 pre-dispatch 失败时会吞掉真实错误, 只抛
              "Unknown error"; run_solver() 会抛出真实错误 (最常见:
              "No valid excitation sources defined" —— 模型缺端口/平面波)。
              详见 references/solver-startup-troubleshooting.md。
           3. 模型必须有至少一个激励源 (Waveguide Port / Discrete Port / Plane Wave),
              否则报 "No valid excitation sources defined"。
           4. 波导端口必须有 PEC 壁(外PEC块布尔减内Vacuum块), 不能只靠背景真空——
              否则端口无法计算模式, 求解失败。
        accuracy_db 当前未传给 CST(HF Solver 属性名版本敏感), 用默认 -30dB。"""
        n = self.update_mesh()
        print(f"    网格单元数: {n}")
        if n == 0:
            print("    [错误] 网格为空, 无法求解")
            return 0

        # 用同步 run_solver() (会抛真实错误), 不用 start_solver() (吞错误为 "Unknown error")
        import time as _t
        t0 = _t.time()
        try:
            self.m.run_solver()
            print(f"    求解完成, 用时 {_t.time()-t0:.0f}s")
            return 1
        except RuntimeError as e:
            msg = str(e)
            # run_solver 抛的是求解器真实错误, 直接报告 (不再当 COM 时序问题重试)
            print(f"    求解失败: {msg[:300]}")
            # 常见真实错误:
            #   "No valid excitation sources defined" -> 模型缺端口/平面波
            #   "Unable to generate mesh lines"       -> 几何/材料/边界问题
            #   "ports defined outside the calculation domain" -> 端口超出背景范围
            return 0

    # ------------------------------------------------------------------ 结果导出
    def export_result(self, tree_item: str, out_file: str | os.PathLike) -> bool:
        """把指定结果树项导出为 ASCII（实测路线：删旧文件→选中→导出→验证产出）。

        tree_item 形如 '1D Results\\S-Parameters\\S1,1'。
        ⚠️ 多条导出必须逐条调用本方法——每条内部立即 select+rebuild 出文件；
           不要把多条 ASCIIExport 攒进 history 后一次 rebuild，回放时全部跟随
           最后一次选中项，文件会全变成同一条曲线（本机实测）。
        ⚠️ 导出完成后立即把该 ASCIIExport 条目从 history 裁掉：history 里残留
           导出语句会让下次打开项目时重放失败——弹 "The ASCII export option is
           not available for the current view (0)" + "Inconsistent model
           information" 两个弹窗（2026-08-29 批量修复 13 个模型实测踩坑，
           花了一轮 _ResizeHistory 批量清理）。
        返回是否真的产出了文件（False = 结果未生成/树路径不对/导出失败）。
        """
        out_path = Path(out_file)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        if out_path.exists():
            out_path.unlink()  # 删旧文件，避免把陈旧文件误判为本次导出成功
        if not self.m.SelectTreeItem(tree_item):
            return False
        out = out_path.as_posix()
        vba = (
            "With ASCIIExport\n"
            " .Reset\n"
            f" .FileName (\"{out}\")\n"
            " .Mode (\"FixedNumber\")\n"
            " .Execute\n"
            "End With"
        )
        self.m.add_to_history(f"Export {out_path.name}", vba)
        self.m.full_history_rebuild()
        ok = out_path.exists()
        try:  # 裁掉刚加的导出条目（此刻必是 history 最后一条），防重开弹窗
            items = self.m._GetHistory()["list"]
            if items and "ASCIIExport" in items[-1].get("contents", ""):
                self.m._ResizeHistory(len(items) - 1)
                self.m.full_history_rebuild()
        except Exception:
            pass  # 裁剪失败不影响导出结果本身
        return ok

    def get_result_1d(self, tree_item: str):
        """直接取 1D 结果对象（含 x/y 数组），不落盘。返回 cst.results Result1D 或 None。"""
        try:
            return self.project.result1d(tree_item)
        except Exception:
            try:
                return self.m.Result1D(tree_item)
            except Exception:
                return None

    # ------------------------------------------------------------------ 存盘
    def save(self, filename: str | None = None) -> "CSTRunner":
        """保存工程。filename 给定则另存为 <project_dir>/<filename>.cst，否则存为目录同名 .cst。
        CST 的 SaveAs 需要 (path, overwrite) 两个参数。"""
        if filename is None:
            name = self.project_dir.name
            target = str(self.project_dir / f"{name}.cst")
        else:
            target = filename if filename.lower().endswith(".cst") else str(self.project_dir / f"{filename}.cst")
        # SaveAs(path, overwrite: bool) — overwrite=True 覆盖已存在文件
        self.m.SaveAs(target, True)
        return self

    def close(self):
        if self.project is not None:
            try:
                self.project.close()
            except Exception:
                pass

    def __del__(self):
        try:
            self.close()
        except Exception:
            pass


if __name__ == "__main__":
    # 自检：连一个临时工程，建一个 brick，确认 API 链路通。
    import tempfile, sys
    r = CSTRunner().new_project(tempfile.mkdtemp(prefix="cst_selftest_"))
    r.add_brick("test", (0, 0, 0), (2, 2, 2), material="PEC", rebuild=True)
    ok = r.shape_exists("test")
    print("selftest: brick exists ->", ok, "| total shapes:", r.num_shapes())
    r.close()
    sys.exit(0 if ok else 1)
