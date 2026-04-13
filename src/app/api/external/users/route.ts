// returns [{ id, email, full_name, role }]
export async function GET() {
    try {
        const url = process.env.NEXT_PUBLIC_GET_PROFILES_URL!

        const res = await fetch(url, {
            headers: {
                'x-api-key': process.env.AWS_API_KEY!,
            },
        })

        const text = await res.text()

        const data = JSON.parse(text)
        return Response.json(data)
    } catch (e) {
        console.error('Route error:', e)
        return Response.json({ error: 'Internal server error' }, { status: 500 })
    }
}
