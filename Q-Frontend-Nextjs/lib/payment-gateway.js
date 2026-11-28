let sdk;
async function loadRazorpay(){
  if(window.Razorpay)return;
  if(!sdk)sdk=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://checkout.razorpay.com/v1/checkout.js';
    script.onload=resolve;
    script.onerror=()=>{script.remove();sdk=null;reject(new Error('Could not load Razorpay. Please retry.'))};
    document.head.appendChild(script);
  });
  await sdk;
}
export async function openGateway(gateway){
  if(gateway.provider==='payu'){
    const form=document.createElement('form');
    form.method='POST';form.action=gateway.url;
    for(const [name,value] of Object.entries(gateway.fields)){
      const input=document.createElement('input');input.type='hidden';input.name=name;input.value=value;form.appendChild(input);
    }
    document.body.appendChild(form);form.submit();return 'redirect';
  }
  await loadRazorpay();
  return new Promise(resolve=>{
    const {provider,...options}=gateway;
    const checkout=new window.Razorpay({...options,retry:{enabled:false},handler:proof=>resolve({proof}),modal:{ondismiss:()=>resolve('dismissed')}});
    checkout.on('payment.failed',()=>resolve('failed'));
    checkout.open();
  });
}
