import { CognitoIdentityClient, GetIdCommand, GetCredentialsForIdentityCommand } from '@aws-sdk/client-cognito-identity'
import { HttpRequest } from '@aws-sdk/protocol-http'
import { SignatureV4 } from '@aws-sdk/signature-v4'
import { Sha256 } from '@aws-crypto/sha256-js'
import { cookies } from 'next/headers'

const REGION = process.env.AWS_REGION!
const IOT_ENDPOINT = process.env.AWS_IOT_ENDPOINT!
const IDENTITY_POOL_ID = process.env.AWS_COGNITO_IDENTITY_POOL!
const USER_POOL_ID = process.env.AWS_USER_POOL_ID!

/**
 * Returns a SigV4-signed WSS URL the client can use to connect to IoT Core.
 * Credentials are obtained from Cognito Identity Pool using the authenticated user's id_token.
 * The URL is valid for ~5 minutes.
 *
 * GET /api/external/iotcore
 */
export async function GET() {
  try {
    const cookieStore = await cookies()
    const idToken = cookieStore.get('id_token')?.value

    if (!idToken) {
      console.error('[iotcore] no id_token cookie found')
      return Response.json({ error: 'Unauthenticated' }, { status: 401 })
    }

    const cognitoClient = new CognitoIdentityClient({ region: REGION })
    const loginKey = `cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}`

    // Step 1: get an Identity ID from the pool
    const { IdentityId } = await cognitoClient.send(new GetIdCommand({
      IdentityPoolId: IDENTITY_POOL_ID,
      Logins: { [loginKey]: idToken },
    }))

    // Step 2: exchange it for temporary AWS credentials
    const { Credentials } = await cognitoClient.send(new GetCredentialsForIdentityCommand({
      IdentityId: IdentityId!,
      Logins: { [loginKey]: idToken },
    }))

    if (!Credentials?.AccessKeyId || !Credentials?.SecretKey) {
      console.error('[iotcore] failed to get credentials from Identity Pool')
      return Response.json({ error: 'CredentialsError' }, { status: 500 })
    }

    console.log('[iotcore] credentials resolved, accessKeyId:', Credentials.AccessKeyId.slice(0, 8) + '…')

    // Step 3: sign a WSS URL for IoT Core
    const signer = new SignatureV4({
      region: REGION,
      service: 'iotdevicegateway',
      credentials: {
        accessKeyId: Credentials.AccessKeyId,
        secretAccessKey: Credentials.SecretKey,
        sessionToken: Credentials.SessionToken,
      },
      sha256: Sha256,
    })

    const request = new HttpRequest({
      method: 'GET',
      protocol: 'wss:',
      hostname: IOT_ENDPOINT,
      path: '/mqtt',
      headers: { host: IOT_ENDPOINT },
      query: {},
    })

    const signed = await signer.presign(request, { expiresIn: 300 })

    const query = Object.entries(signed.query ?? {})
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`)
      .join('&')

    const url = `wss://${IOT_ENDPOINT}/mqtt?${query}`
    console.log('[iotcore] signed URL generated OK:', url)

    return Response.json({ url })
  } catch (err) {
    console.error('[iotcore] failed to generate signed URL:', err)
    const message = err instanceof Error ? err.message : String(err)
    return Response.json({ error: message }, { status: 500 })
  }
}
