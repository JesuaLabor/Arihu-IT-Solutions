/** React 19 hoists <title> and <meta> into <head>. */
export function Meta({ title, description }: { title: string; description: string }) {
  return (
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
    </>
  )
}
