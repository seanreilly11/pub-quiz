interface Props {
  data: object;
}

/**
 * Renders structured data as an `application/ld+json` script.
 *
 * `JSON.stringify` output is escaped for `<` because a `</script>` sequence
 * inside any string field would otherwise close the tag early - the standard
 * XSS vector for inline JSON.
 */
export default function JsonLd({ data }: Props) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
