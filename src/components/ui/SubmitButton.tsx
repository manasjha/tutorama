"use client";

import { useFormStatus } from "react-dom";

import { Button, type ButtonProps } from "./Button";

export function SubmitButton(props: Omit<ButtonProps, "isLoading" | "type"> & { loadingText: string }) {
  const { pending } = useFormStatus();

  return (
    <>
      <Button {...props} type="submit" isLoading={pending} />
      <span className="sr-only" role="status">{pending ? props.loadingText : ""}</span>
    </>
  );
}
