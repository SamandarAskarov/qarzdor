/**
 * Plain anchor for file downloads served by route handlers (/api/export/...).
 * next/link would attempt client-side navigation/prefetch of a file response,
 * so a native <a> is the correct element here.
 */
export function DownloadLink({ href, children, ...props }: React.ComponentProps<"a"> & { href: string }) {
  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}
