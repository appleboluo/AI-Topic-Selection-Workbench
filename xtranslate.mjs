import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'

const exec=promisify(execFile)
const dir=fileURLToPath(new URL('./data/x-translator/',import.meta.url))

// No remote translation service, shell, tools or persistent inference server.
export async function translateX(source,root=dir){
 if(typeof source!=='string'||!source.trim()||[...source].length>700)throw Error('译文源文本无效')
 const extended=source.length>220
 const terms=[['Skydive','Skydive'],['Claude Code','Claude Code'],['ChatGPT','ChatGPT'],['OpenAI','OpenAI'],['evals','评测'],['hill climb on them','根据评测结果持续优化'],['AI agents','AI 智能体'],['vibe coding','氛围编程']]
 const lower=source.toLowerCase()
 const glossary=terms.filter(([term])=>lower.includes(term.toLowerCase())).map(([a,b])=>a+' 翻译成 '+b).join('\n')
 const instruction=glossary?glossary+'\n\n参考上面的信息，将下面的文本简明地翻译成简体中文，注意不需要翻译上文，也不要额外解释：':'将下面的文本简明地翻译成简体中文，不要额外解释：'
 const text=source.replace(/[<>｜\u0000-\u001f]/g,' ')
 const prompt='<｜hy_begin▁of▁sentence｜><｜hy_User｜>'+instruction+'\n\n'+text+'<｜hy_Assistant｜>'
 const {stdout}=await exec('./llama-b13335/llama-completion',
  ['-m','hy.gguf','-c',extended?'2048':'1024','-t','3','-n',extended?'560':'180','--temp','0','-no-cnv','--no-display-prompt','-p',prompt],
  {cwd:root,timeout:extended?65000:35000,maxBuffer:512*1024})
 const zh=stdout.replace(/\s*\[end of text\]\s*$/,'').replace(/\s+/g,' ').trim()
 if(!/\p{Script=Han}/u.test(zh)||zh.length>(extended?1100:320)||/[<>｜]/.test(zh)||/https?:\/\//i.test(zh))throw Error('未取得有效中文')
 return zh
}
