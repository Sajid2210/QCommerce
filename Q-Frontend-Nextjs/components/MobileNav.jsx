import { useEffect, useRef } from 'react';
import { collectionPath, amazonUrl } from '../lib/catalog.mjs';

const paths = {
  Home: 'm3 10 9-7 9 7v10H15v-6H9v6H3z',
  Category: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
};
function Item({ name }) {
  return <>
    {paths[name] ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
      : <img src={'/media/'+name.toLowerCase()+'.svg'} alt="" width="23" height="23" />}
    <span>{name}</span>
  </>;
}

export default function MobileNav({ categories, pathname, openSearch }) {
  const drawer = useRef(null);
  const whatsapp = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g,'');
  useEffect(() => {
    const desktop = matchMedia('(min-width: 761px)');
    const close = () => { if (desktop.matches && drawer.current?.open) drawer.current.close(); };
    desktop.addEventListener('change', close);
    return () => desktop.removeEventListener('change', close);
  }, []);
  return <>
    <nav className="mobile-store-nav" aria-label="Mobile navigation">
      <a href="/" aria-current={pathname==='/' ? 'page' : undefined}><Item name="Home" /></a>
      <button type="button" aria-haspopup="dialog" aria-controls="mobileCategories" onClick={()=>drawer.current.showModal()}><Item name="Category" /></button>
      <button type="button" aria-haspopup="dialog" onClick={openSearch}><Item name="Search" /></button>
      <a href={amazonUrl} target="_blank" rel="noopener noreferrer"><Item name="Amazon" /></a>
      <a href={whatsapp ? 'https://wa.me/'+whatsapp : 'https://wa.me/?text=Quesec%20Bikes'}
        onClick={e=>{if(!whatsapp)e.currentTarget.href='https://wa.me/?text='+encodeURIComponent(document.title+' '+location.href)}}
        target="_blank" rel="noopener noreferrer" aria-label={whatsapp ? 'Chat on WhatsApp' : 'Share on WhatsApp'}><Item name="WhatsApp" /></a>
    </nav>
    <dialog ref={drawer} id="mobileCategories" aria-labelledby="mobileCategoryTitle" onClick={e=>{
      if(e.target===drawer.current && e.clientY<drawer.current.getBoundingClientRect().top)drawer.current.close();
    }}>
      <div className="mobile-category-head"><h2 id="mobileCategoryTitle">Categories</h2>
        <button type="button" aria-label="Close categories" onClick={()=>drawer.current.close()}><span aria-hidden="true">×</span></button>
      </div>
      <div className="mobile-category-grid">
        {categories.map(c=><a key={c.id} href={collectionPath(c,categories)}>
          <img src={c.image} alt="" loading="lazy"/><span>{c.title}</span>
        </a>)}
      </div>
      {!categories.length && <p>No categories available.</p>}
    </dialog>
  </>;
}
