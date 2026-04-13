'use client'

import { useIoTSubscription } from "@/app/_hooks/useIoTSubscription"
import { useState } from "react"
import styles from "./page.module.css"

interface IdentifierPayloadI{
    patient_id: string
    facility_id: string
    payload: any
    topic: string
}


function Payload(message: IdentifierPayloadI){
    const isSensor = message.topic.endsWith('sensor-data')

    return(
        <div className={`${styles.card} ${isSensor ? styles.cardSensor : styles.cardRaw}`}>
            <span className={styles.cardTopic}>{message.topic}</span>
            <div className={styles.cardMeta}>
                <strong>Patient:</strong> {message.patient_id} &nbsp;·&nbsp; <strong>Facility:</strong> {message.facility_id}
            </div>
            <pre className={styles.cardPre}>{JSON.stringify(message.payload, null, 2)}</pre>
        </div>
    )
}

export default function Dashboard(){
    const [messages, setMessages] = useState<IdentifierPayloadI[]>([])

    useIoTSubscription({
        topics: ['xo-medical/dev/facility/+/sensor-data', 'xo-medical/dev/facility/+/raw-sensor-data'],
        onMessage: (topic, payload) => {
            console.log(topic, payload)
            const p = payload as Record<string, any>
            setMessages(prev => [...prev, {
                topic,
                patient_id: p?.patient_id ?? 'unknown',
                facility_id: p?.facility_id ?? 'unknown',
                payload: p,
            }])
        },
    })

    return(
        <div className={styles.container}>
            <h2 className={styles.heading}>Live IoT Messages</h2>
            <div className={styles.legend}>
                <span className={styles.legendItem}>
                    <span className={`${styles.legendDot} ${styles.legendDotSensor}`} />
                    sensor-data
                </span>
                <span className={styles.legendItem}>
                    <span className={`${styles.legendDot} ${styles.legendDotRaw}`} />
                    raw-sensor-data
                </span>
            </div>
            <div className={styles.messageList}>
                {messages.map((msg, i) => (
                    <Payload key={i} {...msg} />
                ))}
                {messages.length === 0 && <p className={styles.empty}>Waiting for messages…</p>}
            </div>
        </div>
    )
}