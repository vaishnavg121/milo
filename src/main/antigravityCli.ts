import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {geminiMetadataSettings} from './antigravityProfile';
const execute=promisify(execFile);

export async function terminalModel(file:string,cwd:string,environment:NodeJS.ProcessEnv,model:string,effort?:string):Promise<string|null>{
  try{
    const result=await execute(file,['--settings',JSON.stringify(geminiMetadataSettings),'models'],{cwd,env:{...environment,AGY_CLI_DISABLE_AUTO_UPDATE:'true'},shell:false,windowsHide:true,timeout:10000,maxBuffer:256*1024});
    const ids=result.stdout.split(/\r?\n/).filter(line=>line.includes('\t')).map(line=>line.split('\t')[0]);
    if(ids.includes(model))return model;
    const combination=effort?`${model}-${effort}`:null;
    return combination&&ids.includes(combination)?combination:null;
  }catch{return null;}
}
