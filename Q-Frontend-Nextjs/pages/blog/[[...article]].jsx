import Breadcrumb from '../../components/Breadcrumb';
import Head from 'next/head';
import {BlogCard} from '../../components/HomeInfo';
import {storeProps} from '../../lib/store-props';

export async function getServerSideProps(context){
  const result=await storeProps(context);
  if(result.props.unavailable)return result;
  const parts=context.params.article||[];
  if(!parts.length)return result;
  const article=result.props.content.blogs.find(b=>b.slug===parts[0]);
  return parts.length===1&&article?{props:{...result.props,article}}:{notFound:true};
}
function formatted(text){
  return text.split(/(\*\*[^*]+\*\*)/g).map((part,i)=>part.startsWith('**')?<strong key={i}>{part.slice(2,-2)}</strong>:part);
}
export default function Blog({content,article}){
  const title=article?.title||'From the Blog';
  return <main className="blog-page">
    <Head><title>{`${title} | Quesec Rides`}</title></Head>
    <Breadcrumb><a href="/">Home</a> / {article?<a href="/blog">Blog</a>:'Blog'}</Breadcrumb>
    <h1>{title}</h1>
    {article?<article className="article-body">
      <small>{article.category}</small><p>{article.summary}</p><img src={article.image} alt=""/>
      {article.details.split(/\r?\n/).filter(s=>s.trim()).map((s,i)=>/^#{1,3}\s/.test(s)?<h2 key={i}>{formatted(s.replace(/^#{1,3}\s+/,''))}</h2>:<p key={i}>{formatted(s)}</p>)}
    </article>:<div className="blog-grid">{content.blogs.length?content.blogs.map(b=><BlogCard key={b.id} blog={b}/>):<p>No published articles yet.</p>}</div>}
  </main>;
}