import {randomUUID} from 'node:crypto';
import {commerce} from '../commerce.mjs';

// Use the normal quote and settlement code without contacting a gateway.
export const capturedPayU={
  open:async ({id,amount})=>({provider:'payu',id,amount}),
  check:async ({id})=>({status:'paid',reference:'test-'+id})
};

export function paidStore(db,deliver){
  return commerce(db,deliver,capturedPayU);
}

export async function placePaidOrder(shop,cart,options={}){
  const delivery=options.delivery??await shop.saveAddress(cart,{
    name:'Test',email:'buyer@example.com',phone:'9876543210',
    address:'Test street',city:'Surat',state:'Gujarat',pin:'395004'
  });
  const opened=await shop.payments.start(cart,{
    method:'payu',requestKey:randomUUID(),...options,useSavedAddress:true,delivery
  });
  const receipt=opened.receipt??(await shop.payments.check(opened.id,cart)).receipt;
  return shop.receipt(cart,receipt);
}
