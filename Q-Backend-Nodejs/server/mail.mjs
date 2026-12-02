export async function sendStoreEmail({to,subject,text},idempotencyKey){
  if(!process.env.RESEND_API_KEY || !process.env.CUSTOMER_OTP_FROM)throw new Error('Email sender is not configured');
  const headers={Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'};
  if(idempotencyKey)headers['Idempotency-Key']=idempotencyKey;
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(10000),headers,
    body:JSON.stringify({from:process.env.CUSTOMER_OTP_FROM,to:[to],subject,text})
  });
  if(!response.ok){
    const details=await response.json().catch(()=>null);
    // Keep customer addresses, email content and credentials out of service logs.
    const code=/^[a-z_]{1,80}$/.test(details?.name)?details.name:'unknown_error';
    const message=String(details?.message??'');
    const hint=/testing emails|test emails/i.test(message)?'test sender restriction':
      /domain.*(not verified|not found|not registered)/i.test(message)?'sender domain unavailable':
      /restricted|permission/i.test(message)?'check API key permissions':'see Resend request log';
    throw new Error('Mail provider returned HTTP '+response.status+' ('+code+', '+hint+')');
  }
}
