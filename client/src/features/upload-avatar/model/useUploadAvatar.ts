import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { uploadAvatar } from '@/shared/api';
import { userKeys } from '@/entities/user';
import { useToast } from '@/shared/ui';
import { isPhotoTooBig } from '../lib/photoSize';

export function useUploadAvatar() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: uploadAvatar,
    onSuccess: (user) => {
      queryClient.setQueryData(userKeys.me(), user);
      toast.show({ kind: 'success', title: 'Photo updated', message: 'Your new photo is saved.' });
    },
    onError: (_error, uri) => {
      toast.show({
        kind: 'error',
        title: "Couldn't upload photo",
        message: 'Check your connection and try again.',
        action: { label: 'Retry', onPress: () => mutation.mutate(uri) },
      });
    },
  });

  const pickAndUpload = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled) return;
    const photo = result.assets[0];
    if (isPhotoTooBig(photo.fileSize)) {
      toast.show({ kind: 'error', title: 'Photo is too big', message: 'Choose a JPG or PNG up to 5 MB.' });
      return;
    }
    mutation.mutate(photo.uri);
  };

  return { pickAndUpload, isPending: mutation.isPending };
}
