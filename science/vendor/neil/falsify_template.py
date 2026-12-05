"""
公式证伪脚本模板 (paper-formula-falsify skill)
============================================================
对本 skill Step 2 纸面审计发现的疑点，做数值验证。

使用方法：
  1. 复制本文件到工作区，重命名为 falsify_<公式号>.py
  2. 按目标公式填充下面的 4 个实验函数（不需要全填，按疑点选）
  3. 运行：python falsify_<公式号>.py
  4. 结果：打印数值表 + 生成 PNG 图

四类标准实验（对应 checklist 的 5 类硬伤）：
  实验1 字面实现退化检测  → 笔误类 (T1/T3)        [必跑: CRITICAL疑点]
  实验2 反例构造          → 约束不等价类 (E1/E2)    [必跑: MAJOR疑点]
  实验3 论文参数复算      → 量纲/创新声称类 (D2/E3)  [按需]
  实验4 参数敏感性扫描    → 漏报边界类 (E3/C4)       [按需]

铁律：每个 MAJOR/CRITICAL 定级必须有至少 1 个数值实验支撑。
纸面直觉会错——曾出现纸面判"投影破坏主瓣"，数值后发现损失仅0.006dB(CLEARED)。
"""
import numpy as np
import matplotlib
matplotlib.use('Agg')          # 无 GUI 后端, 服务器友好
import matplotlib.pyplot as plt
from scipy.optimize import minimize   # 实验2/3 可能用到

# ============================================================
# 全局参数 (按目标论文修改)
# ============================================================
OUT_DIR = '.'                  # 输出目录
PAPER_NAME = 'PaperName'       # 用于图标题 (改英文避免matplotlib中文字体警告)
np.random.seed(42)             # 可复现


# ============================================================
# 实验 1: 字面实现退化检测 (Typo / Dimension check)
# ============================================================
# 用途: 照公式字面写代码(不做善意修正), 检测秩退化/发散/报错
# 对应硬伤: T1 上下标笔误, T3 矩阵维度
# 典型: Li2024 公式(8) b(k) 下标 D1 vs Di
def experiment_1_literal_implementation():
    """
    TODO: 填入目标公式的【字面】实现
    - 严格照抄, 不修正任何疑似笔误
    - 然后跑一个最简场景, 看是否退化
    """
    print('='*60)
    print('实验1: 字面实现退化检测')
    print('='*60)

    # --- TODO: 示例骨架 (按 Li2024 公式8 改写) ---
    N = 20            # 阵元数
    K = 60            # 采样点
    D_true = (np.arange(N)+1) * 0.5   # 真实位置

    # 正确实现
    def steering_correct(k):
        du = k/K
        return np.exp(1j*2*np.pi * D_true * du)   # 各 D_i

    # 笔误实现 (照字面, 全用 D_1)
    D_typo = np.full_like(D_true, D_true[0])
    def steering_typo(k):
        du = k/K
        return np.exp(1j*2*np.pi * D_typo * du)   # 全 D_1

    # 构造 Hankel, 比较 SVD
    def build_hankel(F, B):
        col = 2*K+2-B
        H = np.zeros((B, col), dtype=complex)
        for i in range(B):
            for j in range(col):
                H[i,j] = F[i+j]
        return H

    w0 = np.cos(np.pi*(np.arange(N)-(N-1)/2)/(N+4))**2
    F_c = np.array([w0.conj()@steering_correct(k) for k in range(-K,K+1)])
    F_t = np.array([w0.conj()@steering_typo(k) for k in range(-K,K+1)])
    sv_c = np.linalg.svd(build_hankel(F_c, 40), compute_uv=False)
    sv_t = np.linalg.svd(build_hankel(F_t, 40), compute_uv=False)

    print(f'  正确实现: 有效秩={np.sum(sv_c>1e-10*sv_c[0])}, top5={np.round(sv_c[:5],2)}')
    print(f'  笔误实现: 有效秩={np.sum(sv_t>1e-10*sv_t[0])}, top5={np.round(sv_t[:5],2)}')
    rank_typo = np.sum(sv_t > 1e-10*sv_t[0])
    verdict = 'CRITICAL(秩退化)' if rank_typo <= 1 else '通过'
    print(f'  结论: {verdict}')

    # 出图: 奇异值衰减对比
    fig, ax = plt.subplots(figsize=(8,5))
    ax.semilogy(range(1,len(sv_c)+1), sv_c, 'b-o', ms=4, label='Correct')
    ax.semilogy(range(1,len(sv_t)+1), sv_t, 'r-s', ms=4, label='Literal (typo)')
    ax.set_xlabel('Singular value index'); ax.set_ylabel('Value (log)')
    ax.set_title(f'{PAPER_NAME} Exp1: literal implementation degradation')
    ax.legend(); ax.grid(alpha=0.3); ax.set_xlim(0, 20)
    plt.tight_layout()
    plt.savefig(f'{OUT_DIR}/falsify_exp1_typo.png', dpi=130); plt.close()
    print(f'  图: {OUT_DIR}/falsify_exp1_typo.png')
    return verdict


# ============================================================
# 实验 2: 反例构造 (Constraint-Goal Inequivalence)
# ============================================================
# 用途: 找一个满足论文约束但违背声称目标的点, 证明不等价
# 对应硬伤: E1 闭式解反推约束, E2 min范数 vs 等式约束
# 典型: Li2024 公式(17) 声称 min||w-w_A|| 实际只锁标量投影
def experiment_2_counterexample():
    """
    TODO: 填入
    - step1: 从闭式解反推实际约束方程
    - step2: 构造满足约束但 ||w-w_A|| 任意大的点
    - step3: 对比: 闭式解 vs 真正联合优化的 ||w-w_A||^2
    """
    print('\n' + '='*60)
    print('实验2: 反例构造 (约束不等价验证)')
    print('='*60)

    # --- TODO: 示例骨架 ---
    N = 8
    # 最小反例: w_A = [1,0], 约束变为 w_q[0]=1
    w_A = np.array([1.0, 0.0])
    print('  反例: w_A=[1,0], 论文约束 w_A^H w_q = ||w_A|| 即 w_q[0]=1')
    for T in [0, 5, 50, 500]:
        w_q = np.array([1.0, T])
        feasible = np.isclose(np.abs(w_A.conj()@w_q - np.linalg.norm(w_A)), 0)
        dist2 = np.linalg.norm(w_q-w_A)**2
        print(f'    w_q=[1,{T:>4}]  满足约束={feasible}  ||w_q-w_A||^2={dist2:.0f}')

    print('  → 满足约束但距离任意大, 约束不等价于 min||w-w_A||')
    verdict = 'MAJOR(约束不等价成立)'
    print(f'  结论: {verdict}')
    return verdict


# ============================================================
# 实验 3: 论文参数复算 (Dimensional / Claim verification)
# ============================================================
# 用途: 用论文给定的参数跑公式, 验证声称的数值/性能
# 对应硬伤: D2 dB/线性, E3 投影效果, 创新声称验证
# 典型: Li2024 公式(23) 投影后主瓣损失 (验证是否真的"无损")
def experiment_3_paper_params():
    """
    TODO: 填入论文参数, 跑公式, 对比声称值
    """
    print('\n' + '='*60)
    print('实验3: 论文参数复算')
    print('='*60)
    print('  TODO: 填入论文参数并复算')
    print('  (此实验按需, 不是每个疑点都要)')
    return 'skipped'


# ============================================================
# 实验 4: 参数敏感性扫描 (Boundary / Sensitivity)
# ============================================================
# 用途: 扫一个关键参数, 暴露论文漏报的适用边界
# 对应硬伤: E3 投影边界, C4 Q随迭代变化
# 典型: Li2024 公式(23) 宽零陷宽度对主瓣损失的影响
def experiment_4_sensitivity_scan():
    """
    TODO: 填入扫描参数和评估指标
    """
    print('\n' + '='*60)
    print('实验4: 参数敏感性扫描')
    print('='*60)
    print('  TODO: 扫描关键参数, 画 指标vs参数 曲线')
    print('  (用于暴露论文只展示有利参数的偏颇)')
    return 'skipped'


# ============================================================
# 主入口
# ============================================================
if __name__ == '__main__':
    print(f'论文: {PAPER_NAME}')
    print(f'输出目录: {OUT_DIR}')
    print()

    results = {}
    # 按需取消注释 (默认只跑实验1作为示范)
    results['exp1_typo'] = experiment_1_literal_implementation()
    # results['exp2_counter'] = experiment_2_counterexample()
    # results['exp3_params'] = experiment_3_paper_params()
    # results['exp4_sens']   = experiment_4_sensitivity_scan()

    print('\n' + '='*60)
    print('证伪结果汇总')
    print('='*60)
    for k, v in results.items():
        print(f'  {k}: {v}')
    print('\n注: MAJOR/CRITICAL 定级必须附本脚本输出作为证据。')
