
(function () {
  "use strict";
  function clone(list){return list.map(p=>({...p,remaining:p.bt,ct:null}));}
  function byArrival(a,b){return a.at-b.at||a.order-b.order;}
  function metrics(jobs,segments){
    const rows=jobs.map(p=>{const tat=p.ct-p.at;return{id:p.id,at:p.at,bt:p.bt,ct:p.ct,tat,wt:tat-p.bt};});
    const twt=rows.reduce((s,p)=>s+p.wt,0),ttat=rows.reduce((s,p)=>s+p.tat,0);
    return{rows,segments,twt,awt:twt/rows.length,ttat,atat:ttat/rows.length};
  }
  function nonPreemptive(input,method){
    const jobs=clone(input),segments=[];let time=0,done=0;
    while(done<jobs.length){
      const ready=jobs.filter(p=>p.remaining>0&&p.at<=time);
      if(!ready.length){
        const next=Math.min(...jobs.filter(p=>p.remaining>0).map(p=>p.at));
        if(next>time)segments.push({id:"IDLE",start:time,end:next});
        time=next;continue;
      }
      ready.sort((a,b)=>{
        if(method==="sjf")return a.bt-b.bt||byArrival(a,b);
        if(method==="priority")return a.priority-b.priority||byArrival(a,b);
        return byArrival(a,b);
      });
      const p=ready[0],start=time;time+=p.bt;p.remaining=0;p.ct=time;
      segments.push({id:p.id,start,end:time});done++;
    }
    return metrics(jobs,segments);
  }
  function roundRobin(input,quantum){
    const jobs=clone(input).sort(byArrival),segments=[],queue=[];let time=0,next=0,done=0;
    while(done<jobs.length){
      if(!queue.length){
        if(next<jobs.length&&time<jobs[next].at){
          segments.push({id:"IDLE",start:time,end:jobs[next].at});time=jobs[next].at;
        }
        while(next<jobs.length&&jobs[next].at<=time)queue.push(jobs[next++]);
      }
      const p=queue.shift(),start=time,run=Math.min(quantum,p.remaining);
      time+=run;p.remaining-=run;segments.push({id:p.id,start,end:time});

      while(next<jobs.length&&jobs[next].at<=time)queue.push(jobs[next++]);
      if(p.remaining>0)queue.push(p);else{p.ct=time;done++;}
    }
    return metrics(jobs,segments);
  }
  window.SchedulingAlgorithms={run(processes,algorithm,quantum){
    return algorithm==="rr"?roundRobin(processes,quantum):nonPreemptive(processes,algorithm);
  }};
})();