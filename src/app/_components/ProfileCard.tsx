import styles from './ProfileCard.module.css'

interface ProfileCardProps {
  id: string
  email: string
  name: string
  role: string
  onClick: () => void
}

export default function ProfileCard({ name, role, onClick }: ProfileCardProps) {
  return (
    <button className={styles.card} onClick={onClick}>
      <span className={styles.name}>{name}</span>
      <span className={styles.role}>{role}</span>
    </button>
  )
}
