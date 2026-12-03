import { useTransition, type FormEvent } from "react";

/**
 * Submits a form to a `useActionState` action WITHOUT React clearing the inputs.
 * (With `<form action={…}>`, React 19 resets the form after every submit, even when the
 * server answers "that email is taken", so people would have to type everything again.)
 */
export function useSubmitKeepingValues(dispatch: (formData: FormData) => void) {
  const [, startTransition] = useTransition();
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(formData));
  };
}
