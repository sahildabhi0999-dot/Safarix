import React, { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const DEFAULT_CENTER = [22.9734, 72.5714]

const escapeHtml = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const openStreetMapUrl = (latitude, longitude, zoom = 15) =>
  `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=${zoom}/${latitude}/${longitude}`

const createPinIcon = (marker, highlighted) => {
  const bg = marker.color || (highlighted ? '#123274' : '#2368DE')
  const label = escapeHtml(marker.badge || 'BUS')
  return L.divIcon({
    className: 'safarix-admin-map-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;min-width:34px;height:34px;padding:0 8px;border-radius:9999px;background:${bg};color:#ffffff;font-family:ui-monospace,monospace;font-size:11px;font-weight:700;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(10,29,74,0.35);white-space:nowrap;">${label}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  })
}

const LiveLocationMap = ({ markers = [], focusedId = null, height = 320, zoom = 15 }) => {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const layerGroupRef = useRef(null)

  const validMarkers = useMemo(
    () =>
      (Array.isArray(markers) ? markers : [])
        .map((item, idx) => ({
          ...item,
          id: item?.id ?? `marker-${idx}`,
          latitude: Number(item?.latitude),
          longitude: Number(item?.longitude),
        }))
        .filter(
          (item) =>
            Number.isFinite(item.latitude) &&
            Number.isFinite(item.longitude) &&
            item.latitude >= -90 &&
            item.latitude <= 90 &&
            item.longitude >= -180 &&
            item.longitude <= 180,
        ),
    [markers],
  )

  useEffect(() => {
    const el = containerRef.current
    if (!el || mapRef.current) return undefined

    const map = L.map(el, {
      center: DEFAULT_CENTER,
      zoom,
      scrollWheelZoom: false,
    })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map)

    const group = L.layerGroup().addTo(map)
    mapRef.current = map
    layerGroupRef.current = group

    return () => {
      map.remove()
      mapRef.current = null
      layerGroupRef.current = null
    }
  }, [zoom])

  useEffect(() => {
    const map = mapRef.current
    const group = layerGroupRef.current
    if (!map || !group) return

    group.clearLayers()
    if (validMarkers.length === 0) return

    const points = []
    validMarkers.forEach((item) => {
      const highlighted = focusedId != null && String(item.id) === String(focusedId)
      const marker = L.marker([item.latitude, item.longitude], {
        icon: createPinIcon(item, highlighted),
      })
      const title = escapeHtml(item.title || 'Live location')
      const subtitle = item.subtitle
        ? `<div style="margin-top:2px;font-size:11px;color:#475569;">${escapeHtml(item.subtitle)}</div>`
        : ''
      const coords = `<div style="margin-top:4px;font-family:ui-monospace,monospace;font-size:11px;color:#0f172a;">${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}</div>`
      marker.bindPopup(
        `<div style="min-width:150px;"><strong style="font-size:12px;color:#0A1D4A;">${title}</strong>${subtitle}${coords}</div>`,
      )
      marker.addTo(group)
      if (highlighted) marker.openPopup()
      points.push([item.latitude, item.longitude])
    })

    const focused =
      focusedId != null ? validMarkers.find((item) => String(item.id) === String(focusedId)) : null

    if (focused) {
      map.setView([focused.latitude, focused.longitude], zoom, { animate: true })
    } else if (points.length === 1) {
      map.setView(points[0], zoom)
    } else {
      map.fitBounds(points, { padding: [36, 36], maxZoom: 15 })
    }
    map.invalidateSize()
  }, [validMarkers, focusedId, zoom])

  if (validMarkers.length === 0) return null

  const primary =
    (focusedId != null && validMarkers.find((item) => String(item.id) === String(focusedId))) ||
    validMarkers[0]

  return (
    <div className="border rounded overflow-hidden bg-body">
      <div
        ref={containerRef}
        style={{ height: `${height}px`, width: '100%', position: 'relative', zIndex: 0 }}
      />
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-2 border-top small">
        <span className="font-monospace text-body-secondary">
          {validMarkers.length === 1
            ? `${primary.latitude.toFixed(5)}, ${primary.longitude.toFixed(5)}`
            : `${validMarkers.length} live locations plotted`}
        </span>
        <a
          href={openStreetMapUrl(primary.latitude, primary.longitude, zoom)}
          target="_blank"
          rel="noreferrer"
        >
          Open on OpenStreetMap ↗
        </a>
      </div>
    </div>
  )
}

export default LiveLocationMap
