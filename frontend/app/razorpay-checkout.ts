type RazorpayOptions={
  key:string;
  name:string;
  description:string;
  order_id?:string;
  subscription_id?:string;
  amount?:number;
  currency?:'INR';
  theme:{color:string};
  handler:()=>void;
  modal:{ondismiss:()=>void};
};
type RazorpayConstructor=new(options:RazorpayOptions)=>{open:()=>void};
let loading:Promise<RazorpayConstructor>|undefined;

function loadCheckout(){
  const getCheckout=()=>(window as Window & {Razorpay?:RazorpayConstructor}).Razorpay;
  const existing=getCheckout();
  if(existing) return Promise.resolve(existing);
  return loading??=new Promise<RazorpayConstructor>((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://checkout.razorpay.com/v1/checkout.js';
    script.async=true;
    const failed=()=>{script.remove();loading=undefined;reject(new Error('Razorpay could not load. Try again.'));};
    const timeout=window.setTimeout(failed,12000);
    script.onerror=()=>{window.clearTimeout(timeout);failed();};
    script.onload=()=>{
      window.clearTimeout(timeout);
      const checkout=getCheckout();
      if(checkout) resolve(checkout);
      else failed();
    };
    document.head.append(script);
  });
}

export async function openRazorpay(options:Omit<RazorpayOptions,'name'|'theme'|'handler'|'modal'>){
  const Checkout=await loadCheckout();
  return new Promise<boolean>(resolve=>{
    new Checkout({...options,name:'Captionroom',theme:{color:'#31584b'},
      handler:()=>resolve(true),modal:{ondismiss:()=>resolve(false)}}).open();
  });
}
