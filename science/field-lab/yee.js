// E_y at (i,n), h = Z0 H_z at (i+1/2,n-1/2); lengths in m, times in ns.
const Field = (() => {
  const c=0.299792458, Z=376.7303134, L=10, pi=Math.PI
  const base={kind:'interface', cells:1000, S:0.8, eps:4, mu:1, A:1, f:599.584916, x:2, boundary:'Mur', mode:4}
  function validate(p) {
    if(!p || Object.keys(p).sort().join()!==Object.keys(base).sort().join()) throw Error('Missing or unexpected parameter')
    for(const [key,lo,hi] of [['S',.45,1],['cells',60,1200],['eps',1,9],['mu',1,4],
          ['A',.01,10],['f',100,900],['x',1.8,3],['mode',2,10]]){
      if(!Number.isFinite(p[key])||p[key]<lo||p[key]>hi)
        throw Error(key==='S'?'CFL requires vₘₐₓ Δt / Δx ≤ 1. The run budget also requires S ≥ 0.45.':key+' must be between '+lo+' and '+hi)
    }
    if(!Number.isInteger(p.mode)||p.cells%2)throw Error('Use an even grid and an integer mode.')
    if(!['interface','wave','cavity'].includes(p.kind)||!['Mur','PEC'].includes(p.boundary))throw Error('Unknown geometry or boundary')
    if(p.kind==='cavity'&&p.boundary!=='PEC') throw Error('A closed cavity requires two PEC walls.')
    if(p.kind!=='cavity' && c*1000/(p.f*Math.sqrt(p.eps*p.mu))*p.cells/L<4)
      throw Error('Fewer than four cells per shortest carrier wavelength. Refine the mesh or lower the frequency.')
    return p
  }
  function grid(p){
    const {cells:N,eps,mu,S,A,f,x,mode}=validate(p)
    const jump=p.kind==='interface', standing=p.kind==='cavity', q=Math.sqrt(eps*mu)
    const dx=L/N, v=c/(jump?1:q), dt=dx*S/v, D=c*dt/dx, z=Math.sqrt(mu/eps)
    const E=new Float64Array(N+1), h=new Float64Array(N)
    const a=E.slice(), b=h.slice()
    const k=standing?mode*pi/L:2*pi*f/1000/v
    const pulse=d=>A*Math.exp(-.5*(d/.42)**2)*Math.cos(k*d)
    for(let i=0;i<=N;i++){
      a[i]=D/(jump&&i<=N/2?(i===N/2?(1+eps)/2:1):eps)
      E[i]=standing?A*Math.sin(k*i*dx):pulse(i*dx-x)
      if(i===N)break
      b[i]=D/(jump&&i<N/2?1:mu)
      h[i]=standing?A/z*Math.cos(k*(i+.5)*dx)*S*Math.sin(k*dx/2):
        pulse((i+.5)*dx+v*dt/2-x)/(jump?1:z)
    }
    if(p.boundary==='PEC')E[0]=E[N]=0
    const left=(S-1)/(S+1), right=(D/q-1)/(D/q+1)
    function step(){
      const e0=E[0],e1=E[1],en=E[N],em=E[N-1]
      for(let i=0;i<N;i++)h[i]-=b[i]*(E[i+1]-E[i])
      for(let i=1;i<N;i++)E[i]-=a[i]*(h[i]-h[i-1])
      if(p.boundary==='Mur'){
        E[0]=e1+left*(E[1]-e0)
        E[N]=em+right*(E[N-1]-en)
      }
    }
    function snapshot(n){
      // Average the previous and next magnetic half steps, then adjacent faces.
      const face=h.map((t,i)=>(t-.5*b[i]*(E[i+1]-E[i]))/Z)
      const H=E.map((_,i)=>i===0?face[0]:i===N?face[N-1]:(face[i]+face[i-1])/2)
      return {n,t:n*dt,E:E.slice(),H}
    }
    return {step,snapshot,E,h,dt,dx,v,z,k}
  }
  function centroid(E,dx){
    let a=0,b=0
    for(let i=0;i<E.length;i++){a+=dx*i*E[i]**2;b+=E[i]**2}
    return a/b
  }
  function ratio(a,b,phase){
    const d=b[0]**2+b[1]**2
    if(d<1e-20)throw Error('Reference pulse has no resolvable spectral weight.')
    const r=(a[0]*b[0]+a[1]*b[1])/d,i=(a[1]*b[0]-a[0]*b[1])/d
    return [r*Math.cos(phase)-i*Math.sin(phase),r*Math.sin(phase)+i*Math.cos(phase)]
  }
  function run(p,limits,record=false){
    const start=performance.now(),g=grid(p),{E,dx,dt,v,k,z}=g
    const jump=p.kind==='interface',standing=p.kind==='cavity',N=p.cells
    const ref=jump?grid({...p,eps:1,mu:1}):null
    const steps=Math.ceil((standing?4*L/p.mode:12)/(v*dt)), mid=N/2
    const stride=Math.ceil(steps/240),frames=[],checks=[],warnings=[]
    const ppw=(standing?2*L/p.mode:c*1000/(p.f*Math.sqrt(p.eps*p.mu)))/dx
    if(ppw<20)warnings.push('Below 20 cells per shortest wavelength. Inspect dispersion and the continuum residual.')
    let data={dx,dt,steps,ppw,incidentSpeed:v,materialSpeed:c/Math.sqrt(p.eps*p.mu),materialImpedance:Z*z}
    let zero=[],last=0,probe=Math.round(N/(2*p.mode)),u=centroid(E,dx)
    const inc=[0,0],refl=[0,0],trans=[0,0],omega=2*pi*p.f/1000
    function check(name,observed,expected,tolerance,unit='1',imag=0){
      const error=Math.hypot(observed-expected,imag)
      checks.push({name,observed,imag,expected,unit,error,relative:expected?error/Math.abs(expected):null,tolerance,passed:error<=tolerance})
    }
    for(let n=0;n<=steps;n++){
      if(record&&(n%stride===0||n===steps))frames.push(g.snapshot(n))
      if(jump&&v*n*dt<=5-p.x+2.4){
        const a=Math.cos(omega*n*dt), b=-Math.sin(omega*n*dt)
        const add=(pair,e)=>{pair[0]+=a*e;pair[1]+=b*e}
        add(inc,ref.E[mid-1]);add(refl,E[mid-1]-ref.E[mid-1]);add(trans,E[mid+1])
      }
      if(standing){
        if(last>0&&E[probe]<=0)zero.push((n-1+last/(last-E[probe]))*dt)
        last=E[probe]
      }
      if(p.kind==='wave'&&n===Math.round(1.8/(v*dt))){
        const x1=centroid(E,dx)
        Object.assign(data,{x0:u,x1,t:n*dt})
        check('Centroid speed',(x1-u)/(n*dt),v,v*limits.speedRelative,'m/ns')
      }
      if(n<steps){g.step();if(ref)ref.step()}
    }
    if(jump){
      // Negative exponential DFT. Undo the two reference-plane propagation factors.
      const K1=Math.asin(Math.sin(omega*dt/2)/p.S)
      const K2=Math.asin(Math.sqrt(p.eps*p.mu)*Math.sin(omega*dt/2)/p.S)
      const r=ratio(refl,inc,4*K1),t=ratio(trans,inc,2*(K1+K2))
      const gamma=(z-1)/(z+1),tau=2*z/(z+1)
      const R=r[0]**2+r[1]**2,T=(t[0]**2+t[1]**2)/z
      Object.assign(data,{inc,refl,trans,r,t,R,T,powerTheory:[gamma**2,tau**2/z],K1,K2})
      check('Reflection · continuum',r[0],gamma,limits.reflectionAbsolute,'1',r[1])
      check('Transmission · continuum',t[0],tau,limits.transmissionAbsolute,'1',t[1])
      check('R + T · continuum flux',R+T,1,limits.powerAbsolute)
      if(p.mu===1){
        const a=z*Math.cos(K1), b=Math.cos(K2)
        check('Reflection · grid',r[0],(a-b)/(a+b),limits.discreteComplexDistance,'1',r[1])
        check('Transmission · grid',t[0],2*a/(a+b),limits.discreteComplexDistance,'1',t[1])
      }
    }
    if(standing){
      if(zero.length<2)throw Error('Unresolved cavity frequency')
      data.crossings=zero
      const f=p.mode*v*1000/(2*L)
      check('Free mode frequency',1000/(zero[1]-zero[0]),f,limits.modeFrequencyRelative*f,'MHz')
    }
    if(!checks.every(x=>Number.isFinite(x.error)))throw Error('Non-finite diagnostic')
    return {p,data,checks,warnings,frames,ms:performance.now()-start}
  }
  function sweep(p,limits){
    const rows=[]
    for(const cells of [60,120,240,480]){
      const start=performance.now(),g=grid({...p,kind:'cavity',boundary:'PEC',cells})
      const n=cells/2, t=n*g.dt
      for(let j=0;j<n;j++)g.step()
      let sq=0,max=0
      for(let i=0;i<cells;i++){
        const d=g.E[i]-p.A*Math.sin(g.k*i*g.dx)*Math.cos(g.k*g.v*t)
        sq+=d*d;max=Math.max(max,Math.abs(d))
      }
      const rms=Math.sqrt(sq/cells),relative=rms/(p.A/Math.SQRT2), prev=rows.at(-1)
      const order=prev&&Math.min(prev.relative,relative)>1e-12?Math.log2(prev.relative/relative):null
      rows.push({cells,n,dx:g.dx,dt:g.dt,t,rms,relative,max,order,ms:performance.now()-start,gridBytes:(4*cells+2)*8})
    }
    const order=rows.at(-1).order
    return {rows,passed:order===null?null:order>=limits.orderMin&&order<=limits.orderMax}
  }
  return {base,validate,grid,run,sweep,centroid,c,Z}
})()
if(typeof module!=='undefined')module.exports=Field
