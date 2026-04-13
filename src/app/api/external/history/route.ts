import { S3Client, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb'
import { createGunzip } from 'zlib'
import { Readable } from 'stream'

const creds = {
  accessKeyId: process.env.AWS_ACCESS_KEY_M!,
  secretAccessKey: process.env.AWS_SECRET_KEY_M!,
}

const s3 = new S3Client({ region: process.env.AWS_REGION!, credentials: creds })
const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.AWS_REGION!, credentials: creds }))

const BUCKET = process.env.AWS_S3_BUCKET_NAME!
const TABLE = process.env.AWS_DYNAMO_TABLE!

async function decompressGzip(stream: Readable): Promise<string> {
  return new Promise((resolve, reject) => {
    const gunzip = createGunzip()
    const chunks: Buffer[] = []
    stream.pipe(gunzip)
    gunzip.on('data', (chunk) => chunks.push(chunk))
    gunzip.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
    gunzip.on('error', reject)
  })
}

async function getPatient(patientId: string) {
  for (const sk of [`PATIENT#${patientId.toUpperCase()}`, `PATIENT#${patientId}`]) {
    const res = await dynamo.send(new ScanCommand({
      TableName: TABLE,
      FilterExpression: 'SK = :sk',
      ExpressionAttributeValues: { ':sk': sk },
    }))
    if (res.Items && res.Items.length > 0) return res.Items[0]
  }
  return null
}

export interface PatientSummary {
  patient_id: string
  patient_name: string
  facility_id: string
  count: number
  files_appearing: number
}

/**
 * GET /api/external/history?date=yyyy-mm-dd
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const date = searchParams.get('date')

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ error: 'Invalid or missing date. Use yyyy-mm-dd.' }, { status: 400 })
  }

  const [year, month, day] = date.split('-')
  const prefix = `sensor-data/year=${year}/month=${month}/day=${day}/`

  console.log(`[history] listing s3://${BUCKET}/${prefix}`)

  try {
    console.log(`[history] S3 bucket: ${BUCKET}`)
    console.log(`[history] DynamoDB table: ${TABLE}`)

    console.log(`[history] listing prefix: ${prefix}`)
    const list = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix }))
    const keys = (list.Contents ?? []).map(o => o.Key!).filter(Boolean)
    console.log(`[history] found ${keys.length} file(s):`, keys)

    const countMap = new Map<string, number>()
    const filesMap = new Map<string, Set<string>>()
    const facilityMap = new Map<string, string>()

    await Promise.all(keys.map(async (key) => {
      console.log(`[history] fetching s3 key: ${key}`)
      const obj = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }))
      console.log(`[history] decompressing: ${key}`)
      const text = await decompressGzip(obj.Body as Readable)
      const lines = text.split('\n').filter(l => l.trim())
      console.log(`[history] ${key} → ${lines.length} lines`)

      for (const line of lines) {
        try {
          const record = JSON.parse(line.trim())
          const pid = record?.patient_id.toLowerCase()
          if (!pid) continue
          countMap.set(pid, (countMap.get(pid) ?? 0) + 1)
          if (!filesMap.has(pid)) filesMap.set(pid, new Set())
          filesMap.get(pid)!.add(key)
          if (record?.facility_id) facilityMap.set(pid, record.facility_id)
        } catch {
          // skip malformed lines
        }
      }
    }))

    console.log(`[history] unique patients: ${countMap.size}`, Array.from(countMap.keys()))

    const patients: PatientSummary[] = await Promise.all(
      Array.from(countMap.entries()).map(async ([patient_id, count]) => {
        console.log(`[history] querying dynamo for patient_id: ${patient_id}`)
        const item = await getPatient(patient_id)
        console.log(`[history] dynamo result for ${patient_id}:`, item ?? 'not found')
        return {
          patient_id,
          patient_name: item?.name ?? item?.patient_name ?? 'Unknown',
          facility_id: facilityMap.get(patient_id) ?? item?.facility_id ?? '',
          count,
          files_appearing: filesMap.get(patient_id)?.size ?? 0,
        }
      })
    )

    console.log(`[history] returning ${patients.length} patient summaries`)
    return Response.json({ date, patients })
  } catch (err) {
    console.error('[history] error:', err)
    const message = err instanceof Error ? err.message : String(err)
    return Response.json({ error: message }, { status: 500 })
  }
}
