"""Scientific Evidence Protocol. JSON (also a restricted YAML 1.2 subset)."""
from typing import Literal, Annotated
from pydantic import BaseModel, ConfigDict, Field, model_validator
import json, hashlib
from pathlib import Path

ROOT=Path(__file__).resolve().parent
def canonical(x):
    return json.dumps(x,sort_keys=True,ensure_ascii=True,allow_nan=False,separators=(',',':'))
def sha(x):
    return hashlib.sha256(x).hexdigest()
def digest(x):
    return sha(canonical(x).encode())
def pairs(items):
    d=dict(items)
    if len(d)!=len(items): raise ValueError('Duplicate object key')
    return d
def read(path,limit=2_000_000):
    path=Path(path)
    if not path.is_file() or path.stat().st_size>limit: raise ValueError('Not a bounded regular file')
    with path.open('rb') as f: raw=f.read(limit+1)
    if len(raw)>limit: raise ValueError('File grew beyond limit')
    return raw
def parse(text):
    v=json.loads(text,object_pairs_hook=pairs)
    canonical(v)
    return v
def fixture(name):
    if name not in ('schneider','liu'):raise ValueError('Unknown study')
    return parse(read(ROOT/'studies'/name/'model_spec.yaml'))

class Strict(BaseModel):
    model_config=ConfigDict(strict=True,extra='forbid',allow_inf_nan=False,str_strip_whitespace=True)
Text=Annotated[str,Field(min_length=1,max_length=2000)]
ID=Annotated[str,Field(pattern='^[a-z][a-z0-9-]{1,39}$')]
Hash=Annotated[str,Field(pattern='^[a-f0-9]{64}$')]
Status=Literal['UNEXAMINED','INSUFFICIENT INFORMATION','INCONSISTENT','SUPPORTED BY ANALYTICAL CHECK','SUPPORTED BY NUMERICAL EVIDENCE','REPRODUCED UNDER STATED CONDITIONS','PARTIALLY REPRODUCED','CONTRADICTED UNDER STATED CONDITIONS','INCONCLUSIVE','NOT APPLICABLE']
Kind=Literal['analytical','simulation','synthetic','published physical','own physical','imported','not obtained']

class Source(Strict):
    authors:Text
    year:int
    title:Text
    identifier:Text
    location:Text
    url:Annotated[str,Field(pattern=r'^https://[^\s]+$',max_length=500)]
class Claim(Strict):
    id:ID
    statement:Text
    type:Literal['mathematical','empirical','computational','comparative','predictive','methodological','causal']
    equation:Text
    requires:Text
    falsifier:Text
    review:Literal['manual interpretation','literal','inferred']
    parameterOrigin:Text
class Pulse(Strict):
    kind:Literal['interface','wave','cavity']
    cells:int=Field(ge=60,le=1200,multiple_of=2)
    S:float=Field(ge=.45,le=1)
    eps:float=Field(ge=1,le=9)
    mu:float=Field(ge=1,le=4)
    A:float=Field(ge=.01,le=10)
    f:float=Field(ge=100,le=900)
    x:float=Field(ge=1.8,le=3)
    mode:int=Field(ge=2,le=10)
    boundary:Literal['PEC','Mur']
    @model_validator(mode='after')
    def physical(self):
        if self.kind=='cavity' and self.boundary!='PEC':raise ValueError('PEC walls required')
        if self.kind!='cavity' and 299.792458*self.cells/(10*self.f*(self.eps*self.mu)**.5)<4:
            raise ValueError('Unresolved wavelength')
        return self
class TaskCase(Strict):
    policy:Literal['RM','FP','EDF']
    cost:int=Field(ge=1,le=5)
    costA:int=Field(ge=1,le=5)
    periodA:int=Field(ge=2,le=12)
    periodB:int=Field(ge=2,le=12)
    horizon:int=Field(ge=2,le=60)
class Model(Strict):
    geometry:Text
    excitation:Text
    solver:Literal['yee/1','chronos/5646a26']
    benchmarks:Text
    assumptions:list[Text]=Field(min_length=1,max_length=16)
    units:dict[str,str]
    parameters:list[Pulse|TaskCase]=Field(min_length=1,max_length=10)
    @model_validator(mode='after')
    def template(self):
        em=self.solver=='yee/1'
        template=fixture('schneider' if em else 'liu')['model_spec']
        if any(getattr(self,k)!=template[k] for k in ('units','geometry','excitation')):
            raise ValueError('Unsupported units, geometry or excitation')
        if not all(isinstance(p,Pulse if em else TaskCase) for p in self.parameters):
            raise ValueError('Backend parameter mismatch')
        return self
class Study(Strict):
    schemaVersion:Literal['sep/1']
    id:ID
    title:Text
    source:Source
    claim:Claim
    model_spec:Model
    limitations:list[Text]=Field(min_length=1,max_length=16)
    hypothesis:Text
    @model_validator(mode='after')
    def relation(self):
        if not self.claim.id.startswith(self.id+'-'):raise ValueError('Orphan claim')
        return self
class Artifact(Strict):
    input:Hash
    observations:Hash
    payload:Hash
class Execution(Strict):
    commit:Text
    files:dict[str,Hash]
    runtime:dict[str,Text]
    started:Text
    seconds:float=Field(ge=0)
    seed:None
    state:Literal['SUCCEEDED']
    trace:dict
class Verification(Strict):
    status:Status
    targets:dict[str,float]
    evidence:list[Kind]
    discrepancies:list[dict]
    scope:Text
class Evidence(Strict):
    study:Study
    execution:Execution
    formula:list[dict]
    observations:list[dict]=Field(min_length=1,max_length=10)
    verification:Verification
    hashes:Artifact
