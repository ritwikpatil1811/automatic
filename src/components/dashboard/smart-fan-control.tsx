'use client';

import { useState, useRef, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { availableIcons, type Room } from '@/app/lib/data';
import { detectPerson } from '@/ai/flows/detect-person-flow';
import { PersonStanding, Video, VideoOff, Users } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Loader2 } from 'lucide-react';

type SmartFanControlProps = {
  rooms: Room[];
  setRooms: (rooms: Room[] | ((prevRooms: Room[]) => Room[])) => void;
};

export function SmartFanControl({ rooms, setRooms }: SmartFanControlProps) {
  const [isDetecting, setIsDetecting] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isDetectorOn, setIsDetectorOn] = useState(false);
  const [personCount, setPersonCount] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { toast } = useToast();
  const detectionIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isDetectorOn) {
      getCameraPermission();
    } else {
      stopCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDetectorOn]);

  useEffect(() => {
    if (isDetectorOn && hasCameraPermission) {
      runDetection();
      detectionIntervalRef.current = setInterval(runDetection, 30000);
    } else {
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current);
      }
    }
    return () => {
      if (detectionIntervalRef.current) {
        clearInterval(detectionIntervalRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDetectorOn, hasCameraPermission]);

  const getCameraPermission = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      console.error('Camera API not supported');
      toast({
        variant: 'destructive',
        title: 'Camera Not Supported',
        description: 'Your browser does not support camera access.',
      });
      setHasCameraPermission(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setHasCameraPermission(true);
    } catch (error) {
      console.error('Error accessing camera:', error);
      setHasCameraPermission(false);
      toast({
        variant: 'destructive',
        title: 'Camera Access Denied',
        description: 'Please enable camera permissions in your browser settings to use this feature.',
      });
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
      setHasCameraPermission(null);
      setPersonCount(null);
    }
  };

  const runDetection = async () => {
    if (!videoRef.current || !canvasRef.current || !videoRef.current.srcObject) return;
    if (videoRef.current.readyState < 3) return;
    if (isDetecting) return;
    
    setIsDetecting(true);
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (context) {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const photoDataUri = canvas.toDataURL('image/jpeg');

      try {
        const { personDetected, personCount, fanIsOn, error, turnFanOn, turnFanOff } = await detectPerson({ photoDataUri });
        
        if (error) {
          toast({
            variant: 'destructive',
            title: 'Detection Paused',
            description: error,
          });
          setIsDetecting(false);
          return;
        }

        setPersonCount(personCount);
        updateRoomOccupancy(personCount);
        updateFanStatus(fanIsOn);

        toast({
          title: 'Detection Result',
          description: `Person(s): ${personCount}. Fan is ${fanIsOn ? 'On' : 'Off'}.`,
        });

        if (turnFanOn) {
          turnOnFans();
        } else if (turnFanOff) {
          turnOffFans();
        }
      } catch (error) {
        console.error('Detection error', error);
        toast({
          variant: 'destructive',
          title: 'Detection Failed',
          description: 'Could not analyze the camera feed.',
        });
      }
    }
    setIsDetecting(false);
  };

  const updateRoomOccupancy = (newOccupancy: number) => {
    setRooms(prevRooms =>
      prevRooms.map(room => {
        if (room.id === 'living-room') {
          return { ...room, occupants: newOccupancy };
        }
        return room;
      })
    );
  };

  const updateFanStatus = (fanIsOn: boolean) => {
    setRooms(prevRooms =>
      prevRooms.map(room => {
        if (room.id === 'living-room') {
          return { 
            ...room, 
            devices: room.devices.map(d => {
              if (d.icon === availableIcons.Fan) {
                return { ...d, status: fanIsOn ? 'On' : 'Off' };
              }
              return d;
            })
          };
        }
        return room;
      })
    );
  };

  const turnOnFans = () => {
    let fansTurnedOn = false;
    setRooms(prevRooms => {
      const updatedRooms = prevRooms.map(room => {
        if (room.id !== 'living-room') return room;
        const isFanOff = room.devices.some(d => d.icon === availableIcons.Fan && d.status === 'Off');

        if (isFanOff) {
            fansTurnedOn = true;
            return {
                ...room,
                devices: room.devices.map(d => {
                    if (d.icon === availableIcons.Fan && d.status === 'Off') {
                        return { ...d, status: 'On' as 'On' | 'Off' };
                    }
                    return d;
                }),
            };
        }
        return room;
      });
      if (fansTurnedOn) {
        toast({
            title: 'Fan Activated',
            description: 'A person was detected. The fan has been automatically turned on.',
        });
      }
      return updatedRooms;
    });
  };

  const turnOffFans = () => {
    let fansTurnedOff = false;
    setRooms(prevRooms => {
      const updatedRooms = prevRooms.map(room => {
        if (room.id !== 'living-room') return room;
        
        const isFanOn = room.devices.some(d => d.icon === availableIcons.Fan && d.status === 'On');

        if (isFanOn) {
          fansTurnedOff = true;
          return {
            ...room,
            devices: room.devices.map(d => {
                if (d.icon === availableIcons.Fan && d.status === 'On') {
                    return { ...d, status: 'Off' as 'On' | 'Off' };
                }
                return d;
            }),
          };
        }
        return room;
      });

      if (fansTurnedOff) {
        toast({
          variant: 'destructive',
          title: 'Energy Saved!',
          description: 'An empty room was detected. Fans have been automatically turned off.',
        });
      }
      return updatedRooms;
    });
  };

  const handleManualDetection = () => {
    if (isDetectorOn && hasCameraPermission) {
      runDetection();
    } else {
      toast({
        variant: 'destructive',
        title: 'Detector not ready',
        description: 'Please turn on the person detector and grant camera permissions first.',
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Smart Fan Control</CardTitle>
        <CardDescription>
          Enable the camera to automatically turn off fans in empty rooms. The detector runs automatically every 30 seconds.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center space-x-2">
          <Switch id="detector-switch" checked={isDetectorOn} onCheckedChange={setIsDetectorOn} />
          <label htmlFor="detector-switch">
            {isDetectorOn ? 'Person Detector is ON' : 'Person Detector is OFF'}
          </label>
        </div>
        {isDetectorOn && (
          <div className="relative aspect-video w-full max-w-lg rounded-md border bg-muted">
            <video ref={videoRef} className="h-full w-full rounded-md object-cover" autoPlay muted playsInline />
            <canvas ref={canvasRef} className="hidden" />
            {isDetecting && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                <Loader2 className="h-10 w-10 animate-spin text-white" />
              </div>
            )}
            {personCount !== null && !isDetecting && (
              <div className="absolute top-2 left-2 flex items-center gap-2 rounded-full bg-black/50 px-3 py-1 text-white">
                <Users className="h-5 w-5" />
                <span className="text-lg font-bold">{personCount}</span>
              </div>
            )}
            {hasCameraPermission === false && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-destructive">
                <VideoOff className="h-12 w-12" />
                <p className="font-semibold">Camera access denied.</p>
                <p className="text-sm">Please enable camera permissions in your browser settings.</p>
              </div>
            )}
            {hasCameraPermission === null && !isDetecting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                <Video className="h-12 w-12" />
                <p>Waiting for camera...</p>
              </div>
            )}
          </div>
        )}
        {isDetectorOn && hasCameraPermission && (
          <Button onClick={handleManualDetection} disabled={isDetecting}>
            {isDetecting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Detecting...
              </>
            ) : (
              <>
                <PersonStanding className="mr-2 h-4 w-4" />
                Run Detection Now
              </>
            )}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
