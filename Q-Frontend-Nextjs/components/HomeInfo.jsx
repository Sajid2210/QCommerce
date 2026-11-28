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
      <section className="journey" aria-labelledby="journeyTitle">
        <div className="journey-layout">
          <div className="journey-image">
            <picture>
              <source
                media="(max-width: 800px)"
                width="360"
                height="240"
                srcSet="/media/b14a6d6de532.jpg"
              />
              <img
                width="1920"
                height="530"
                src="/media/18cc721a7ce1.jpg"
                alt="A cyclist riding through a mountain forest"
              />
            </picture>
          </div>
          <div className="journey-copy">
            <h2 id="journeyTitle">Our Journey</h2>
            <p className="journey-lead">Some rides get you to work. Others take the long way home.</p>
            <p>
              At Quesec Bikes, we start with a simple question: where do you want to ride? For some
              riders, it&#8217;s the familiar streets of a morning commute. For others, it&#8217;s the
              trail they&#8217;ve passed a hundred times and finally decided to try.
            </p>
            <p>
              That&#8217;s what brings our collection together. Different bikes, different routes, and
              room to find your own pace.
            </p>
            <a href="#guide">
              Explore the ride guide <span aria-hidden="true">&#8599;</span>
            </a>
          </div>
        </div>
      </section>
      {!!blogs.length && <section id="blogShelf" className="blog-shelf" aria-labelledby="blogTitle">
        <h2 id="blogTitle">From the Blog</h2>
        <ScrollRail id="blogRail" className="blog-rail" dots>
          {blogs.map(blog=><BlogCard key={blog.id} blog={blog}/>)}
        </ScrollRail>
        <a href="/blog">View all articles</a>
      </section>}
      <StoreInfo/>
    </>
  );
}
