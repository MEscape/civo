'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import type { SubmitEvent } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useController, useForm, useWatch } from 'react-hook-form';

import { useReportUnsavedChanges } from '@hooks/use-unsaved-changes';

import { applyActionError } from '@lib/actions';

import {
  AUTH_ERROR_CODES,
  AUTH_VALIDATION_CODES,
} from '../../application/contracts/auth-constraints';
import { updateOwnProfileAction } from '../actions/update-own-profile-action';
import { profileSchema } from '../schemas/profile-schema';

import { useAuthErrorText } from './use-auth-error-text';

import type { ProfileView } from '../../application/contracts/profile-views';
import type { z } from 'zod';

type ProfileValues = z.infer<typeof profileSchema>;

interface CommittedImageState {
  readonly base: string | null;
  readonly url: string | null;
}

function resolveCommittedUrl(
  committed: CommittedImageState | null,
  current: string | null,
): string | null {
  return committed !== null && committed.base === current ? committed.url : null;
}

function resolvePersistedImage(
  committed: CommittedImageState | null,
  current: string | null,
): string | null {
  return committed !== null && committed.base === current ? committed.url : current;
}

function toProfileFormData(values: ProfileValues): FormData {
  const data = new FormData();
  data.set('name', values.name);
  data.set('removeImage', String(values.removeImage));
  if (values.image) {
    data.set('image', values.image);
  }
  return data;
}

export function useProfileForm(profile: Pick<ProfileView, 'name' | 'image'>) {
  const errorText = useAuthErrorText();
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: profile.name, removeImage: false, image: undefined },
  });
  const [isPending, startTransition] = useTransition();
  const [isSaved, setIsSaved] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState<string | null>(null);
  const [committedImage, setCommittedImage] = useState<CommittedImageState | null>(null);
  const [imageErrorCode, setImageErrorCode] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const photoButton = useRef<HTMLButtonElement | null>(null);
  const submitting = useRef(false);

  const removeImage = useWatch({ control: form.control, name: 'removeImage' });
  const selectedImage = useWatch({ control: form.control, name: 'image' });
  const { field: controlledImage } = useController({ control: form.control, name: 'image' });
  const { field: nameField } = useController({ control: form.control, name: 'name' });

  useReportUnsavedChanges(form.formState.isDirty);

  useEffect(
    () => () => {
      if (selectedPreviewUrl !== null) {
        URL.revokeObjectURL(selectedPreviewUrl);
      }
    },
    [selectedPreviewUrl],
  );

  const committedUrl = resolveCommittedUrl(committedImage, profile.image);
  useEffect(
    () => () => {
      if (committedUrl !== null) {
        URL.revokeObjectURL(committedUrl);
      }
    },
    [committedUrl],
  );

  function chooseImage(file: File | undefined) {
    setIsSaved(false);
    form.clearErrors('image');
    const isValid = profileSchema.shape.image.safeParse(file).success;
    const isAcceptedFile = file !== undefined && isValid;
    setImageErrorCode(isValid ? null : AUTH_VALIDATION_CODES.profileImageInvalid);
    form.setValue('image', isAcceptedFile ? file : undefined, {
      shouldDirty: true,
      shouldValidate: true,
    });
    if (isAcceptedFile && form.getValues('removeImage')) {
      form.setValue('removeImage', false, { shouldDirty: true });
    }
    setSelectedPreviewUrl(isAcceptedFile ? URL.createObjectURL(file) : null);
  }

  function clearPhotoSelection() {
    chooseImage(undefined);
    if (fileInput.current) {
      fileInput.current.value = '';
    }
  }

  const persistedImage = resolvePersistedImage(committedImage, profile.image);

  function removePhoto() {
    clearPhotoSelection();
    if (persistedImage !== null) {
      form.setValue('removeImage', true, { shouldDirty: true });
    }
  }

  function submit(values: ProfileValues) {
    if (submitting.current) {
      return;
    }
    submitting.current = true;
    setErrorCode(null);
    setIsSaved(false);
    startTransition(async () => {
      try {
        const result = await updateOwnProfileAction(toProfileFormData(values));
        if (!result.ok) {
          setErrorCode(applyActionError(result.error, form.setError));
          return;
        }
        if (values.removeImage) {
          setCommittedImage({ base: profile.image, url: null });
        } else if (values.image) {
          // Dedicated object URL with independent cleanup until RSC delivers the new `profile.image`.
          setCommittedImage({ base: profile.image, url: URL.createObjectURL(values.image) });
        }
        setSelectedPreviewUrl(null);
        form.reset({ name: values.name, removeImage: false, image: undefined });
        if (fileInput.current) {
          fileInput.current.value = '';
        }
        setIsSaved(true);
      } catch {
        setErrorCode(AUTH_ERROR_CODES.providerFailed);
      } finally {
        submitting.current = false;
      }
    });
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    if (imageErrorCode !== null) {
      event.preventDefault();
      photoButton.current?.focus();
      return;
    }
    return form.handleSubmit(submit)(event);
  }

  const imageField = {
    name: controlledImage.name,
    onBlur: controlledImage.onBlur,
    ref: (node: HTMLInputElement | null) => {
      fileInput.current = node;
    },
  };

  return {
    form,
    isPending,
    isSaved,
    errorText,
    imageField,
    nameField,
    photoButtonRef: (node: HTMLButtonElement | null) => {
      photoButton.current = node;
      controlledImage.ref(node);
    },
    openFilePicker: () => fileInput.current?.click(),
    clearPhotoSelection,
    fileName: selectedImage?.name,
    hasPhotoSelection: selectedImage !== undefined || imageErrorCode !== null,
    canRemovePhoto: persistedImage !== null && !removeImage,
    imageError: errorText(imageErrorCode ?? form.formState.errors.image?.message),
    chooseImage,
    removePhoto,
    image: removeImage ? null : (selectedPreviewUrl ?? persistedImage),
    formError: errorText(errorCode) ?? null,
    handleSubmit,
  };
}
