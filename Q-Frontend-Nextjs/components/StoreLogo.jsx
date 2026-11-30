export default function StoreLogo({ placement, logos }) {
  const header = placement === 'header';
  const desktop = logos ? logos[placement + 'Desktop'] : '/media/quesec-logo-' + (header ? 'desktop' : 'footer') + '.png';
  const mobile = logos ? logos[placement + 'Mobile'] : '/media/quesec-logo-' + (header ? 'mobile' : 'footer') + '.png';
  if (!desktop && !mobile) return null;
  const visibility = !desktop ? ' mobile-logo-only' : !mobile ? ' desktop-logo-only' : '';
  return <a href="/" aria-label="Quesec Rides home" className={(header ? 'brand' : 'footer-brand') + visibility}>
    <picture>
      {mobile && <source media="(max-width: 800px)" srcSet={mobile} width={header ? 144 : 224} height={header ? 40 : 84} />}
      <img src={desktop || mobile} width={header ? 176 : 224} height={header ? 44 : 84} alt="Quesec Rides" />
    </picture>
  </a>;
}
