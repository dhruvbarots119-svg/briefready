/** Shows the whole idea with one real message, before the visitor types anything. */
export function HeroDemo() {
  const asks: [string, string][] = [
    ["“modern”", "Which sites do you like?"],
    ["“quickly”", "What date must it be live?"],
    ["Never said", "What is the budget? Who decides?"],
  ];
  return (
    <figure className="max-w-md lg:justify-self-end" aria-label="An example of what BriefReady finds">
      <figcaption className="text-base text-soft">Your client writes</figcaption>
      <p className="mt-2 w-fit rounded-3xl rounded-bl-md bg-mist px-5 py-3 text-lg">
        Build a <span className="hl hl-unclear">modern</span> website <span className="hl hl-unclear">quickly</span>.
      </p>
      <p className="mt-6 text-base text-soft">You need to ask</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-lg">
        {asks.map(([said, ask]) => (
          <div key={said} className="contents">
            <dt className="text-soft">{said}</dt>
            <dd className="font-medium">{ask}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
