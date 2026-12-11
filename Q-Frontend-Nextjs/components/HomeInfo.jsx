import StoreInfo from './StoreInfo';
import ScrollRail from './ScrollRail';
export function BlogCard({blog}){
  return <article className="blog-card"><a href={'/blog/'+blog.slug}>
    <picture>{blog.mobile && <source media="(max-width:800px)" srcSet={blog.mobile}/>}<img src={blog.image} alt=""/></picture>
    <div><small>{blog.category}</small><h3>{blog.title}</h3><p>{blog.summary}</p></div>
  </a></article>;
}
export default function HomeInfo({blogs}) {
  return (
    <>
      {!!blogs.length && <section id="blogShelf" className="blog-shelf" aria-labelledby="blogTitle">
        <h2 id="blogTitle">From the Blog</h2>
        <ScrollRail id="blogRail" className="blog-rail" dots>
          {blogs.map(blog=><BlogCard key={blog.id} blog={blog}/>)}
        </ScrollRail>
        <a href="/blog">View all articles</a>
      </section>}
      <StoreInfo showBusinessLocation />
    </>
  );
}
