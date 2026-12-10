'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAppDispatch, useAppSelector } from '@/store';
import { apiSlice } from '@/store/apiSlice';
import { setSocketConnected, addNotification } from '../features/messageSlice';

const SOCKET_SERVER_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL || 'https://letterportalbackend.onrender.com';

let sharedSocket: Socket | null = null;
let socketSubscribers = 0;

export function useSocket() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.user);
  const isConnected = useAppSelector((state) => state.message.isConnected);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    socketSubscribers += 1;
    if (!sharedSocket) {
      sharedSocket = io(SOCKET_SERVER_URL, {
        transports: ['websocket', 'polling'],
        autoConnect: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 2000,
      });
    }
    const socket = sharedSocket;
    socketRef.current = socket;

    const handleConnect = () => {
      dispatch(setSocketConnected(true));
      if (currentUser?.id) {
        socket.emit('join:user', {
          userId: currentUser.id,
          role: currentUser.role,
          directoryId: currentUser.directory_id,
        });
      }
    };

    const handleDisconnect = () => {
      dispatch(setSocketConnected(false));
    };

    const handleLetterCreated = (data: { reference_no: string; subject: string; sender: string }) => {
      dispatch(
        addNotification({
          title: 'New Letter Received',
          message: `${data.reference_no} - "${data.subject}" submitted by ${data.sender}.`,
          type: 'info',
          referenceNo: data.reference_no,
        })
      );
      dispatch(apiSlice.util.invalidateTags(['Letters', 'Stats']));
    };

    const handleLetterAction = (data: { reference_no: string; action: string; actor: string }) => {
      dispatch(
        addNotification({
          title: 'Letter Stage Updated',
          message: `${data.reference_no} was updated: ${data.action} by ${data.actor}.`,
          type: data.action.includes('Endorsed') ? 'success' : 'info',
          referenceNo: data.reference_no,
        })
      );
      dispatch(apiSlice.util.invalidateTags(['Letters', 'Stats']));
    };

    const handleLetterComment = (data: { reference_no: string; author: string; text: string }) => {
      dispatch(
        addNotification({
          title: 'New Minute / Directive Added',
          message: `${data.author} commented on ${data.reference_no}: "${data.text}".`,
          type: 'warning',
          referenceNo: data.reference_no,
        })
      );
      dispatch(apiSlice.util.invalidateTags(['Letters']));
    };

    const handleLetterUpdated = () => {
      dispatch(apiSlice.util.invalidateTags(['Letters', { type: 'Letter', id: 'LIST' }, 'Stats', 'Notifications']));
    };

    const handleAssetUpdated = () => {
      dispatch(apiSlice.util.invalidateTags(['Templates', 'Stamps', 'Stamp', 'Signatures']));
    };

    const handleNotificationNew = (data: { title?: string; message?: string; reference_no?: string }) => {
      if (data?.title && data?.message) {
        dispatch(
          addNotification({
            title: data.title,
            message: data.message,
            type: 'info',
            referenceNo: data.reference_no,
          })
        );
      }
      dispatch(apiSlice.util.invalidateTags(['Notifications']));
    };

    if (socket.connected) {
      handleConnect();
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('letter:created', handleLetterCreated);
    socket.on('letter:updated', handleLetterUpdated);
    socket.on('letter:action', handleLetterAction);
    socket.on('letter:comment', handleLetterComment);
    socket.on('asset:updated', handleAssetUpdated);
    socket.on('notification:new', handleNotificationNew);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('letter:created', handleLetterCreated);
      socket.off('letter:updated', handleLetterUpdated);
      socket.off('letter:action', handleLetterAction);
      socket.off('letter:comment', handleLetterComment);
      socket.off('asset:updated', handleAssetUpdated);
      socket.off('notification:new', handleNotificationNew);
      socketSubscribers -= 1;
      if (socketSubscribers <= 0 && sharedSocket) {
        sharedSocket.disconnect();
        sharedSocket = null;
        socketSubscribers = 0;
      }
    };
  }, [dispatch, currentUser?.id, currentUser?.role, currentUser?.directory_id]);

  const emitEvent = (eventName: string, payload: unknown) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit(eventName, payload);
    }
  };

  return {
    isConnected,
    socket: socketRef.current,
    emitEvent,
  };
}
