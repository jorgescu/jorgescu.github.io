"""Use Agent Trace's SQLite store and generic state vocabulary, with a separate header."""
import json
from types import SimpleNamespace
from vendor.agent_trace.storage import Store, digest, anchor, checked_event, STATE_FOR_CODE
from vendor.agent_trace.contracts import State, TERMINAL, TRANSITIONS, Budget

OPERATIONS=('read local specification','validate extraction','check formula','compile experiment',
            'authorize backend','execute solver','parse observations','compare evidence','assemble manifest')
class Journal:
    def __init__(self,input_hash,path=':memory:'):
        self.store=Store(path)
        self.run=self.store.start(SimpleNamespace(id='science',budget=Budget()),0)
        self.header=dict(schema='science-trace/1',input=input_hash,provider='local deterministic',events=[])
        self.prev=anchor(self.header)
        self.seq=self.calls=0
        self.emit(0,'state','opened')
        self.emit(0,'state','started')
    def emit(self,i,stage,code):
        if stage=='state': self.state=STATE_FOR_CODE.get(code,'FAILED')
        self.calls+=int(code=='dispatch')
        ev=dict(seq=self.seq+1,parent=self.seq or None,stage=stage,code=code,tool=None,state=self.state,calls=self.calls,tokens=0)
        checked_event(ev)
        ev['operation']=OPERATIONS[i]
        self.prev=digest([self.prev,ev])
        self.store.append(self.run,ev,self.prev)
        self.seq+=1
    def export(self):
        rows=self.store.db.execute('SELECT payload,hash FROM events WHERE run=? ORDER BY seq',(self.run,))
        obj={**self.header,'events':[dict(json.loads(p),hash=h) for p,h in rows]}
        verify_trace(obj)
        return obj

def verify_trace(obj):
    state=None
    previous=anchor(obj)
    calls=0
    if obj['schema']!='science-trace/1' or obj['provider']!='local deterministic' or not 2<=len(obj['events'])<=40:
        raise ValueError('Unknown journal')
    for i,item in enumerate(obj['events'],1):
        ev=dict(item)
        h=ev.pop('hash')
        if ev['seq']!=i or ev['parent']!=(i-1 or None) or digest([previous,ev])!=h:
            raise ValueError('Broken journal chain')
        previous=h
        if ev.pop('operation') not in OPERATIONS: raise ValueError('Unknown operation')
        checked_event(ev)
        calls+=int(ev['code']=='dispatch')
        if ev['calls']!=calls or calls>1 or ev['tokens'] or ev['tool'] is not None:raise ValueError('Bad accounting')
        new=State(ev['state'])
        if ev['stage']=='state':
            if new not in ({State.PENDING} if state is None else TRANSITIONS.get(state,set())):
                raise ValueError('Illegal transition')
        elif state!=new or state in TERMINAL: raise ValueError('Event out of order')
        state=new
    if state not in TERMINAL: raise ValueError('Incomplete trace')
    return state
