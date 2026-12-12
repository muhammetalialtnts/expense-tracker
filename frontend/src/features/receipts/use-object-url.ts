import { useEffect, useState } from 'react'

interface ObjectUrl {
  blob: Blob
  href: string
}

/** A temporary URL for a downloaded file, released when the file changes or the component goes. */
export function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [objectUrl, setObjectUrl] = useState<ObjectUrl>()
  useEffect(() => {
    if (!blob) return
    const href = URL.createObjectURL(blob)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL is an external resource created here
    setObjectUrl({ blob, href })
    return () => {
      URL.revokeObjectURL(href)
    }
  }, [blob])
  // A URL for an earlier file is already released; never hand it out.
  return objectUrl && objectUrl.blob === blob ? objectUrl.href : undefined
}
