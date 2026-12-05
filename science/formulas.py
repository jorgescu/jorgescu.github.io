"""Closed expressions. Never evaluate imported strings."""
import sympy as sp
from sympy.physics.units import ohm, second, meter, hertz
from sympy.physics.units.systems.si import SI

def audit(em):
    rows=[]
    def check(name,result,expected,method,domain,limit):
        rows.append(dict(name=name,method=method,domain=domain,limit=limit,
                         result=str(result),expected=str(expected),passed=bool(result==expected)))
    if em:
        a,b=sp.symbols('Z1 Z2',positive=True)
        r=(b-a)/(b+a)
        t=2*b/(a+b)
        def test(name,r,e,m):
            check(name,r,e,m,'Positive real impedances in Ω, lossless normal incidence',
                  'Continuum formulas only. Loss and discrete power normalization are excluded.')
        test('Power conservation',sp.factor(r*r+a/b*t*t),1,'Symbolic rational simplification')
        test('Matched load',r.subs(b,a),0,'Substitution')
        test('Low impedance limit',sp.limit(r,b,0,dir='+'),-1,'One-sided limit')
        test('Pole outside domain',sp.solve(a+b,b),[],'Positive-symbol equation solve')
        test('Amplitude squared alone fails',sp.simplify((r*r+t*t).subs(b,a/2)),sp.Rational(5,9),
             'Exact counterexample to R + |τ|² = 1')
        test('Dimensions',SI.get_dimensional_expr((2*ohm)/ohm),1,'SymPy SI impedance ratio')
        test('Schneider continuum target',r.subs(b,a/2),-sp.Rational(1,3),'Exact impedance substitution')
    else:
        bound=2*(sp.sqrt(2)-1)
        check('Above sufficient bound',bool(sp.Rational(9,10)>bound),True,'Exact radical comparison',
              'Two periodic independent tasks, D = T','Only the trace and response-time test establish this example.')
        check('Response of B',2+sp.ceiling(sp.Integer(4)/2),4,'Substitution at the least fixed point from 2 → 3 → 4',
              'T=(2,5), C=(1,2), A higher priority','No blocking or release jitter.')
        check('Utilization dimension',SI.get_dimensional_expr(second/second),1,'SymPy SI cost/period ratio',
              'Both measured in the same clock','Does not verify clock calibration.')
    return rows
