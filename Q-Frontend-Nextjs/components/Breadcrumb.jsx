import {useEffect,useRef} from 'react';

export default function Breadcrumb({children}){
  const nav=useRef(null),track=useRef(null);
  useEffect(()=>{
    const el=nav.current,line=track.current;
    const measure=()=>{
      const overflow=Math.max(0,line.offsetWidth-el.clientWidth);
      el.style.setProperty('--crumb-shift',-overflow+'px');
      el.toggleAttribute('data-overflow',overflow>1);
    };
    const observer=new ResizeObserver(measure);
    observer.observe(el);observer.observe(line);measure();
    return ()=>observer.disconnect();
  },[]);
  return <nav className="category-crumbs" aria-label="Breadcrumb" ref={nav}><span className="crumb-track" ref={track}>{children}</span></nav>;
}
