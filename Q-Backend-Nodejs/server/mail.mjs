export async function sendStoreEmail({to,subject,text},idempotencyKey){
  if(!process.env.RESEND_API_KEY || !process.env.CUSTOMER_OTP_FROM)throw new Error('Email sender is not configured');
  const headers={Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'};
  if(idempotencyKey)headers['Idempotency-Key']=idempotencyKey;
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(10000),headers,
    body:JSON.stringify({from:process.env.CUSTOMER_OTP_FROM,to:[to],subject,text})
  });
  if(!response.ok)throw new Error('Mail provider returned HTTP '+response.status);
}
