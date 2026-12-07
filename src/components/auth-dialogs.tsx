'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2, LogIn, UserRoundPlus } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSession } from '@/components/session-provider'

const loginForm = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
})

const registerForm = z.object({
  displayName: z.string().trim().min(2, 'At least 2 characters').max(24),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters').max(72),
})

type LoginForm = z.infer<typeof loginForm>
type RegisterForm = z.infer<typeof registerForm>

export function AuthDialog({
  open,
  onOpenChange,
  defaultTab = 'login',
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  defaultTab?: 'login' | 'register'
}) {
  const { auth } = useSession()
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  const login = useForm<LoginForm>({ resolver: zodResolver(loginForm), defaultValues: { email: '', password: '' } })
  const register = useForm<RegisterForm>({
    resolver: zodResolver(registerForm),
    defaultValues: { displayName: '', email: '', password: '' },
  })

  async function onLogin(values: LoginForm) {
    setBusy(true)
    const res = await auth('login', values)
    setBusy(false)
    if (res.ok) {
      toast.success(`Welcome back, ${res.data.displayName}`)
      onOpenChange(false)
      login.reset()
    } else {
      toast.error(res.error.message)
    }
  }

  async function onRegister(values: RegisterForm) {
    setBusy(true)
    const res = await auth('register', values)
    setBusy(false)
    if (res.ok) {
      toast.success(`Account created — you're signed in as ${res.data.displayName}`)
      onOpenChange(false)
      register.reset()
      router.refresh()
    } else {
      toast.error(res.error.message)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Save your auction record</DialogTitle>
          <DialogDescription>
            Accounts are optional — guests can play everything. Register to keep your name, rooms and
            history across devices.
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue={defaultTab}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="login">Sign in</TabsTrigger>
            <TabsTrigger value="register">Create account</TabsTrigger>
          </TabsList>
          <TabsContent value="login" className="pt-4">
            <form onSubmit={login.handleSubmit(onLogin)} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="login-email">Email</Label>
                <Input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" {...login.register('email')} />
                {login.formState.errors.email && (
                  <p className="text-xs text-destructive">{login.formState.errors.email.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="login-password">Password</Label>
                <Input id="login-password" type="password" autoComplete="current-password" {...login.register('password')} />
                {login.formState.errors.password && (
                  <p className="text-xs text-destructive">{login.formState.errors.password.message}</p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
                Sign in
              </Button>
            </form>
          </TabsContent>
          <TabsContent value="register" className="pt-4">
            <form onSubmit={register.handleSubmit(onRegister)} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="reg-name">Display name</Label>
                <Input id="reg-name" placeholder="How the auction room sees you" {...register.register('displayName')} />
                {register.formState.errors.displayName && (
                  <p className="text-xs text-destructive">{register.formState.errors.displayName.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-email">Email</Label>
                <Input id="reg-email" type="email" autoComplete="email" placeholder="you@example.com" {...register.register('email')} />
                {register.formState.errors.email && (
                  <p className="text-xs text-destructive">{register.formState.errors.email.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-password">Password</Label>
                <Input id="reg-password" type="password" autoComplete="new-password" placeholder="At least 8 characters" {...register.register('password')} />
                {register.formState.errors.password && (
                  <p className="text-xs text-destructive">{register.formState.errors.password.message}</p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <UserRoundPlus className="size-4" />}
                Create account
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
