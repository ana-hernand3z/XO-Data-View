import styles from './PatientCard.module.css'

interface PatientCardI {
    patient_id: string
    patient_name: string
    facility_id: string
    count: number
    files_appearing: number
}

export default function PatientCard({ patient_name, facility_id, count, files_appearing }: PatientCardI) {
    return (
        <div className={styles.card}>
            <div className={styles.header}>
                <div className={styles.name}>{patient_name}</div>
                <div className={styles.stats}>
                    <span className={styles.entryCount}>{count} {count === 1 ? 'entry' : 'entries'}</span>
                    <span className={styles.fileCount}>{files_appearing} {files_appearing === 1 ? 'file' : 'files'}</span>
                </div>
            </div>
            <div className={styles.divider} />
            <div className={styles.footer}>
                <div className={styles.meta}>
                    <span className={styles.badge}>{facility_id}</span>
                </div>
            </div>
        </div>
    )
}
