import styles from './layout.module.css'

export default function DashboardLayout ({ children }: { children: React.ReactNode }) {
    return(
        <div className={styles.shell}>
            <nav className={styles.nav}>
                <a href="/dashboard" className={styles.navLink}>Home</a>
                <a href="/dashboard/history" className={styles.navLink}>History</a>
            </nav>
            <main className={styles.content}>
                {children}
            </main>
        </div>
    )
}
