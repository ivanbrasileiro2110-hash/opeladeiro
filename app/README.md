# Opeladeiro nativo (Android e iOS) com Capacitor

O app nativo é o mesmo site (`index.html`) dentro de um aplicativo. O ID é `app.opeladeiro`.

## Build do Android pelo GitHub (recomendado, não precisa de Android Studio)
O workflow `.github/workflows/android.yml` gera o `.aab` na aba Actions > "Android (.aab)" > Run workflow (também roda quando `app/`, `package.json` ou `capacitor.config.json` mudam).
- Versão: `versionCode` = número da execução + 100, `versionName` 1.0.N, automáticos.
- Segredos do repositório (Settings > Secrets and variables > Actions): `ANDROID_KEYSTORE_B64` (keystore em base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Com os 4, o `.aab` sai assinado (`opeladeiro.aab`); sem eles sai `opeladeiro-unsigned.aab`, que a Play não aceita.
- Push nativo (opcional): segredo `GOOGLE_SERVICES_JSON_B64` com o `google-services.json` do Firebase em base64.
- O `.aab` fica em Actions > execução > Artifacts por 30 dias. Envie na Play Console (teste fechado primeiro).
- Gerar a keystore (uma vez, no seu computador): `keytool -genkeypair -v -keystore opeladeiro-upload.keystore -alias opeladeiro -keyalg RSA -keysize 2048 -validity 10000`. Guarde o arquivo e as senhas fora do repositório. Para o segredo: `base64 -i opeladeiro-upload.keystore | pbcopy` (Mac).

## Primeira vez, build manual (precisa de computador com Node 20+)
1. `npm install`
2. `npx cap add android` e, num Mac, `npx cap add ios`
3. `npm run cap:sync`
4. Android: `npm run cap:android` abre o Android Studio. Build > Generate Signed Bundle (.aab).
5. iOS: `npm run cap:ios` abre o Xcode. Product > Archive > enviar para a App Store Connect.

## Guardar para sempre (não subir no GitHub)
- Keystore de assinatura do Android e sua senha. Perdeu, perdeu a conta do app: use também o Play App Signing.
- Chaves do Firebase (`google-services.json`) e da Apple (APNs).

## Notificações nativas (depois das contas)
- Android: projeto no Firebase com o app `app.opeladeiro`, `google-services.json` em `android/app/`.
- iOS: capability Push Notifications no Xcode + chave APNs (.p8) enviada ao Firebase.
- No site e no app instalado pelo navegador as notificações já funcionam por Web Push (função `send-push`).
- App nativo: o código já registra o token (`@capacitor/push-notifications`) e a função `send-push` envia por FCM v1. Falta só configurar: secret `FCM_SERVICE_ACCOUNT` (JSON da conta de serviço do Firebase) no Supabase, `google-services.json` no Android e a chave APNs no Firebase para iOS. Depois do build, testar em 2 aparelhos reais.

## Links obrigatórios nas lojas
- Política de privacidade: /privacidade/ · Termos: /termos/ · Exclusão de conta: Perfil > Excluir minha conta (dentro do app)
