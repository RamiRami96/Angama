import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { collectErrorMessages, getErrorMessage, getFormBanner } from '@/shared/lib';
import { loginSchema, type LoginValues } from './schema';
import { useLogin } from './useLogin';

export function useLoginForm() {
  const login = useLogin();
  const [serverError, setServerError] = useState<string | null>(null);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: { email: '', password: '' },
  });

  const submit = form.handleSubmit((values) => {
    setServerError(null);
    login.mutate(values, { onError: (error) => setServerError(getErrorMessage(error)) });
  });

  const { errors, submitCount } = form.formState;
  const fieldMessages = submitCount > 0 ? collectErrorMessages(errors) : [];

  return {
    control: form.control,
    errors,
    submit,
    isPending: login.isPending,
    banner: getFormBanner(fieldMessages, serverError),
  };
}
