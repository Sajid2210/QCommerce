import {RequestError} from './commerce.mjs';
import {upload} from './content.mjs';

const invalid=message=>new RequestError(400,message);
const maxBytes=5900000;

function downloadUrl(link){
  let shared;
  try{shared=new URL(link)}catch{throw invalid('Enter a Google Drive file link.')}
  if(shared.origin!=='https://drive.google.com'||shared.username||shared.password)throw invalid('Enter a Google Drive file link.');
  const id=shared.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/)?.[1]
    || (['/uc','/open'].includes(shared.pathname)&&shared.searchParams.get('id'));
  if(!id||!/^[-\w]{1,200}$/.test(id))throw invalid('Choose an individual Drive image file.');
  const url=new URL('https://drive.usercontent.google.com/download');
  url.search=new URLSearchParams({id,export:'download',confirm:'t'});
  if(shared.searchParams.has('resourcekey'))url.searchParams.set('resourcekey',shared.searchParams.get('resourcekey'));
  return url;
}

export async function importDriveImage(db,link,request=fetch){
  let url=downloadUrl(link);
  const signal=AbortSignal.timeout(30000);
  try{
    for(let attempt=0;attempt<5;attempt++){
      const response=await request(url,{redirect:'manual',signal});
      if([301,302,303,307,308].includes(response.status)){
        await response.body?.cancel();
        const location=response.headers.get('location');
        if(!location)break;
        url=new URL(location,url);
        if(url.protocol!=='https:'||url.port||url.username||url.password||
          !(url.hostname==='drive.usercontent.google.com'||url.hostname==='drive.google.com'||url.hostname.endsWith('.googleusercontent.com')))break;
        continue;
      }
      if(!response.ok||!response.body||response.headers.get('content-type')?.includes('text/html')){
        await response.body?.cancel();break;
      }
      if(Number(response.headers.get('content-length'))>maxBytes){
        await response.body.cancel();throw invalid('Choose an image smaller than 5.9 MB.');
      }
      const chunks=[];let size=0;
      for await(const part of response.body){
        size+=part.length;
        if(size>maxBytes)throw invalid('Choose an image smaller than 5.9 MB.');
        chunks.push(part);
      }
      return await upload(db,{data:Buffer.concat(chunks).toString('base64')});
    }
  }catch(err){
    if(err instanceof RequestError)throw err;
    throw invalid('Image import failed. Check the Drive link and try again.');
  }
  throw invalid('Drive could not provide the image. Enable Anyone with the link and allow downloads.');
}
