export function withinSchedule(schedule: {timeZone?:unknown;dayOfWeek?:unknown;startTime?:unknown;endTime?:unknown},now:number,duration:number):boolean {
 const pattern=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
 if(typeof schedule.timeZone!=="string"||typeof schedule.startTime!=="string"||typeof schedule.endTime!=="string"||!pattern.test(schedule.startTime)||!pattern.test(schedule.endTime)||schedule.startTime>=schedule.endTime)return false;
 try {
  const format=new Intl.DateTimeFormat("en-CA",{timeZone:schedule.timeZone,year:"numeric",month:"2-digit",day:"2-digit",weekday:"long",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  const parts=(time:number)=>Object.fromEntries(format.formatToParts(new Date(time)).map(part=>[part.type,part.value]));
  const start=parts(now);const end=parts(now+duration);const clock=(part:Record<string,string>)=>(Number(part.hour)*3600+Number(part.minute)*60+Number(part.second))*1000;
  const bound=(value:string)=>{const [hour,minute]=value.split(":").map(Number);return(hour!*60+minute!)*60000};
  return start.weekday===schedule.dayOfWeek&&start.year===end.year&&start.month===end.month&&start.day===end.day&&clock(start)+(now%1000)>=bound(schedule.startTime)&&clock(end)+((now+duration)%1000)<=bound(schedule.endTime);
 }catch{return false}
}
