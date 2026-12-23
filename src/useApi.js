import { useCallback, useEffect, useState } from 'react'

/** Reads an address now and then every so often (no address: nothing). Returns the data, a way to replace it and to read it again. */
export function useApi(request, path, every = 60_000) {
  const [data, setData] = useState(null)
  const load = useCallback(async () => {
    if (!path) return
    try {
      const response = await request(path)
      if (response.ok) setData(await response.json())
    } catch { /* try again at the next tick */ }
  }, [request, path])
  useEffect(() => {
    load()
    const timer = setInterval(load, every)
    return () => clearInterval(timer)
  }, [load, every])
  return [data, setData, load]
}
