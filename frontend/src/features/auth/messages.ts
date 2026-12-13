import type { Translation } from '@/i18n/types'

const en = {
  email: 'Email',
  password: 'Password',
  name: 'Name',
  passwordHint: (min: number) => `At least ${String(min)} characters.`,
  intro:
    'See your subscriptions and spending in one place. Know what you pay for, and when the next payment is due.',
  login: {
    title: 'Sign in',
    description: 'Welcome back. Sign in to see your money.',
    newHere: 'New here?',
    createAccountLink: 'Create an account',
    submit: 'Sign in',
    submitting: 'Signing in…',
  },
  register: {
    title: 'Create an account',
    description: 'Start tracking your expenses in a minute.',
    haveAccount: 'Already have an account?',
    signInLink: 'Sign in',
    submit: 'Create account',
    submitting: 'Creating account…',
    welcome: (name: string) => `Welcome, ${name}!`,
  },
  session: {
    checking: 'Checking your session…',
    errorTitle: 'Could not check your session',
    errorDescription: 'The server did not respond. Check your connection and try again.',
  },
  logoutFailed: 'Could not sign out. Please try again.',
  errors: {
    invalidCredentials: 'Incorrect email or password.',
    invalidPassword: 'Incorrect password.',
    emailTaken: 'An account with this email already exists.',
  },
  validation: {
    enterEmail: 'Enter your email address.',
    validEmail: 'Enter a valid email address.',
    enterName: 'Enter your name.',
    nameTooLong: (max: number) => `Name must be at most ${String(max)} characters.`,
    passwordTooShort: (min: number) => `Password must be at least ${String(min)} characters.`,
    passwordTooLong: (max: number) => `Password must be at most ${String(max)} characters.`,
    enterPassword: 'Enter your password.',
  },
}

const tr: Translation<typeof en> = {
  email: 'E-posta',
  password: 'Şifre',
  name: 'Ad',
  passwordHint: (min) => `En az ${String(min)} karakter.`,
  intro:
    'Aboneliklerini ve harcamalarını tek yerde gör. Neye ne kadar ödediğini, sıradaki ödemenin ne zaman geleceğini bil.',
  login: {
    title: 'Giriş yap',
    description: 'Tekrar hoş geldin. Paranı görmek için giriş yap.',
    newHere: 'Yeni misin?',
    createAccountLink: 'Hesap oluştur',
    submit: 'Giriş yap',
    submitting: 'Giriş yapılıyor…',
  },
  register: {
    title: 'Hesap oluştur',
    description: 'Harcamalarını bir dakika içinde takip etmeye başla.',
    haveAccount: 'Zaten hesabın var mı?',
    signInLink: 'Giriş yap',
    submit: 'Hesap oluştur',
    submitting: 'Hesap oluşturuluyor…',
    welcome: (name) => `Hoş geldin, ${name}!`,
  },
  session: {
    checking: 'Oturumun kontrol ediliyor…',
    errorTitle: 'Oturumun kontrol edilemedi',
    errorDescription: 'Sunucu yanıt vermedi. Bağlantını kontrol edip tekrar dene.',
  },
  logoutFailed: 'Çıkış yapılamadı. Lütfen tekrar dene.',
  errors: {
    invalidCredentials: 'E-posta veya şifre yanlış.',
    invalidPassword: 'Şifre yanlış.',
    emailTaken: 'Bu e-posta ile kayıtlı bir hesap zaten var.',
  },
  validation: {
    enterEmail: 'E-posta adresini gir.',
    validEmail: 'Geçerli bir e-posta adresi gir.',
    enterName: 'Adını gir.',
    nameTooLong: (max) => `Ad en fazla ${String(max)} karakter olabilir.`,
    passwordTooShort: (min) => `Şifre en az ${String(min)} karakter olmalı.`,
    passwordTooLong: (max) => `Şifre en fazla ${String(max)} karakter olabilir.`,
    enterPassword: 'Şifreni gir.',
  },
}

export const authMessages = { en, tr }
