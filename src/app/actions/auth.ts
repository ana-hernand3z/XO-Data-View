'use server'
import { cookies } from 'next/headers'

const COGNITO_ENDPOINT = `https://cognito-idp.${process.env.AWS_REGION}.amazonaws.com/`
const CLIENT_ID = process.env.AWS_COGNITO_CLIENT_ID!

export async function initiateCustomAuth(email: string) {
  try {
    const res = await fetch(COGNITO_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth',
      },
      body: JSON.stringify({
        AuthFlow: 'CUSTOM_AUTH',
        ClientId: CLIENT_ID,
        AuthParameters: { USERNAME: email },
      }),
    })
    const data = await res.json()
    console.log('[initiateCustomAuth] status:', res.status, '| challenge_type:', data?.ChallengeParameters?.challenge_type, '| hasSession:', !!data?.Session)
    return data as {
      Session: string
      ChallengeParameters: { challenge_type: 'PIN_VERIFY' | 'PIN_SETUP' | 'ACCOUNT_LOCKED' }
    }
  } catch (err) {
    console.error('[initiateCustomAuth]', err)
    throw err
  }
}

export async function respondToChallenge(session: string, email: string, pin: string, isSetup: boolean) {
  try {
    const answer = isSetup ? JSON.stringify({ new_pin: pin }) : pin

    const res = await fetch(COGNITO_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': 'AWSCognitoIdentityProviderService.RespondToAuthChallenge',
      },
      body: JSON.stringify({
        ChallengeName: 'CUSTOM_CHALLENGE',
        ClientId: CLIENT_ID,
        Session: session,
        ChallengeResponses: {
          USERNAME: email,
          ANSWER: answer,
        },
      }),
    })
    const data = await res.json()
    console.log('[respondToChallenge] status:', res.status, '| hasAuthResult:', !!data?.AuthenticationResult, '| error:', data?.__type)
    if (data.AuthenticationResult) {
      const cookieStore = await cookies()
      cookieStore.set('id_token',      data.AuthenticationResult.IdToken,      { httpOnly: true, secure: true, path: '/' })
      cookieStore.set('access_token',  data.AuthenticationResult.AccessToken,  { httpOnly: true, secure: true, path: '/' })
      cookieStore.set('refresh_token', data.AuthenticationResult.RefreshToken, { httpOnly: true, secure: true, path: '/' })
      console.log('[respondToChallenge] cookies set, auth complete')
      return { success: true }
    }

    // Wrong PIN or other error
    return { success: false, error: data.__type ?? 'AuthError' }
  } catch (err) {
    console.error('[respondToChallenge]', err)
    return { success: false, error: 'NetworkError' }
  }
}
