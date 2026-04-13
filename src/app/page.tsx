'use client'
import { useEffect, useState } from "react";
import ProfileCard from "./_components/ProfileCard";
import PinInput from "./_components/PinInput";
import styles from "./page.module.css";

interface UserI {
  id: string
  email: string
  name: string
  role: string
}

export default function Home() {
  const [users, setUsers] = useState<UserI[]>([])
  const [selectedUser, setSelectedUser] = useState<UserI | null>(null)

  async function getUsers() {
    const response = await fetch('/api/external/users')
    if (!response.ok) {
      console.error('Failed:', response.status, await response.text())
      return
    }
    const data = await response.json()

    const mapped: UserI[] = data.users.map((u: { id: string; email: string; full_name: string; role: string }) => ({
      id: u.id,
      email: u.email,
      name: u.full_name,
      role: u.role,
    }))
    setUsers(mapped)
  }

  useEffect(() => {
    getUsers()
  }, [])

  return (
    <>
      <div className={styles.grid}>
        {users.map((user) => (
          <ProfileCard
            key={user.id}
            id={user.id}
            email={user.email}
            name={user.name}
            role={user.role}
            onClick={() => setSelectedUser(user)}
          />
        ))}
      </div>
      {selectedUser && (
        <PinInput
          userName={selectedUser.name}
          email={selectedUser.email}
          onClose={() => setSelectedUser(null)}
        />
      )}
    </>
  )
}
