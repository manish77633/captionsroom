import { ArrowUpRightIcon } from './landing-icons';

type VideoReview = { name: string; role: string; src: string; poster: string; captions: string };
type WrittenReview = { name: string; role: string; quote: string };

const videoReviews: readonly VideoReview[] = [];
const sampleClips = [
  { src: '/videos/finance-3.mp4', poster: '/videos/finance-3.webp', title: 'Mr Finance editing sample' },
  { src: '/caption-speech-sample.mp4', poster: '/videos/review-speech-poster.webp', title: 'Wikitongues speech sample' },
] as const;
const writtenReviews: readonly WrittenReview[] = [];

export function CustomerReviews() {
  return <section id="reviews" className="cr-wrap cr-reviews" aria-labelledby="reviews-heading">
    <header className="cr-reviews-heading cr-reveal-block">
      <h2 id="reviews-heading">Customer <em>reviews.</em></h2>
      <p>Watch sample footage while customer reviews are being collected.</p>
    </header>
    <div className="cr-reviews-grid">
      {[0, 1].map(index => {
        const review = videoReviews[index];
        return <article key={index} className={'cr-review-video cr-reveal-block cr-review-video-' + index}>
          {review ? <>
            <video controls playsInline preload="none" src={review.src} poster={review.poster} aria-label={review.name + ' video review'}>
              <track kind="captions" src={review.captions} srcLang="en" label="English" />
            </video>
            <footer><strong>{review.name}</strong><span>{review.role}</span></footer>
          </> : <>
            <video controls playsInline preload="none" src={sampleClips[index].src}
              poster={sampleClips[index].poster}
              aria-label={sampleClips[index].title} />
            <footer><strong>{sampleClips[index].title}</strong><span>Editing sample</span></footer>
          </>}
        </article>;
      })}
      <div className="cr-review-written cr-reveal-block">
        {writtenReviews.length ? writtenReviews.map(review =>
          <figure key={review.name + review.quote}><blockquote>{review.quote}</blockquote>
            <figcaption><strong>{review.name}</strong><span>{review.role}</span></figcaption></figure>
        ) : <div className="cr-review-written-empty">
          <span aria-hidden="true">“</span>
          <h3>Written reviews</h3><p>No written customer reviews have been published yet.</p>
          <a href="/preview">Try the sample editor <ArrowUpRightIcon width={16} height={16} /></a>
        </div>}
      </div>
    </div>
  </section>;
}

