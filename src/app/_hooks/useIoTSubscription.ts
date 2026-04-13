'use client'
import { useEffect, useRef } from 'react'

interface UseIoTSubscriptionOptions {
  topics: string | string[]
  onMessage: (topic: string, payload: unknown) => void
  onError?: (err: unknown) => void
  enabled?: boolean
}

// Encode a UTF-8 string as MQTT string (2-byte length prefix + bytes)
function mqttStr(s: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(s))
  return [(bytes.length >> 8) & 0xff, bytes.length & 0xff, ...bytes]
}

// Build a minimal MQTT CONNECT packet
function buildConnect(): Uint8Array {
  const payload = [
    ...mqttStr('MQTT'),   // protocol name
    4,                     // protocol level (3.1.1)
    0,                     // connect flags (no auth)
    0, 60,                 // keep-alive 60s
    ...mqttStr(`iot-debug-${Math.random().toString(36).slice(2)}`), // client id
  ]
  return new Uint8Array([0x10, payload.length, ...payload])
}

// Build an MQTT SUBSCRIBE packet for a list of topics
function buildSubscribe(topics: string[], packetId = 1): Uint8Array {
  const payload: number[] = [
    (packetId >> 8) & 0xff, packetId & 0xff,
    ...topics.flatMap(t => [...mqttStr(t), 1]), // QoS 1
  ]
  return new Uint8Array([0x82, payload.length, ...payload])
}

// Parse topic + payload out of an MQTT PUBLISH packet (byte array)
function parsePublish(data: Uint8Array): { topic: string; payload: string } | null {
  try {
    let i = 0
    const firstByte = data[i++]
    if ((firstByte & 0xf0) !== 0x30) return null // not PUBLISH

    // decode remaining length (variable)
    let multiplier = 1, remaining = 0, byte
    do {
      byte = data[i++]
      remaining += (byte & 0x7f) * multiplier
      multiplier *= 128
    } while (byte & 0x80)

    const topicLen = (data[i] << 8) | data[i + 1]; i += 2
    const topic = new TextDecoder().decode(data.slice(i, i + topicLen)); i += topicLen
    if (firstByte & 0x06) i += 2 // skip packet id if QoS > 0
    const payload = new TextDecoder().decode(data.slice(i))
    return { topic, payload }
  } catch {
    return null
  }
}

export function useIoTSubscription({
  topics,
  onMessage,
  onError,
  enabled = true,
}: UseIoTSubscriptionOptions) {
  const wsRef = useRef<WebSocket | null>(null)
  const onMessageRef = useRef(onMessage)
  const onErrorRef = useRef(onError)
  onMessageRef.current = onMessage
  onErrorRef.current = onError

  useEffect(() => {
    if (!enabled) return

    let cancelled = false

    async function start() {
      const res = await fetch('/api/external/iotcore')
      if (!res.ok) throw new Error(`Failed to get IoT signed URL: ${res.status}`)
      const { url } = await res.json()

      if (cancelled) return

      console.log('[IoT] connecting…')
      const ws = new WebSocket(url, ['mqtt'])
      ws.binaryType = 'arraybuffer'
      wsRef.current = ws

      const topicList = Array.isArray(topics) ? topics : [topics]

      ws.onopen = () => {
        console.log('[IoT] WebSocket open, sending CONNECT…')
        ws.send(buildConnect())
      }

      ws.onmessage = (event) => {
        const data = new Uint8Array(event.data as ArrayBuffer)
        const firstByte = data[0]

        if ((firstByte & 0xf0) === 0x20) {
          // CONNACK
          const returnCode = data[3]
          if (returnCode === 0) {
            console.log('[IoT] CONNACK OK, subscribing to:', topicList)
            ws.send(buildSubscribe(topicList))
          } else {
            console.error('[IoT] CONNACK refused, return code:', returnCode)
          }
          return
        }

        if ((firstByte & 0xf0) === 0x90) {
          // SUBACK
          console.log('[IoT] subscribed OK')
          return
        }

        if ((firstByte & 0xf0) === 0x30) {
          // PUBLISH
          const msg = parsePublish(data)
          if (!msg) return
          console.log('[IoT] message on', msg.topic, msg.payload)
          try {
            onMessageRef.current(msg.topic, JSON.parse(msg.payload))
          } catch {
            onMessageRef.current(msg.topic, msg.payload)
          }
        }
      }

      ws.onerror = (err) => {
        // console.error('[IoT] WebSocket error:', err)
        onErrorRef.current?.(err)
      }

      ws.onclose = (ev) => {
        console.log('[IoT] connection closed, code:', ev.code, 'reason:', ev.reason)
      }
    }

    start().catch((err) => {
      console.error('[IoT] setup error:', err)
      onErrorRef.current?.(err)
    })

    return () => {
      cancelled = true
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [enabled, JSON.stringify(topics)])
}
