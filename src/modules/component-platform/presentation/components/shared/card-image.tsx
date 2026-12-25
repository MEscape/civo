/** The decorative picture on top of a card; the card's title carries the meaning. */
export function CardImage({ src }: { readonly src: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the URL comes from municipal content on any host; next/image would need each host allow-listed
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      className="h-40 w-full bg-canvas object-cover"
    />
  );
}
