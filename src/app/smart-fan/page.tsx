'use client';

import { useState, useRef, useEffect } from 'react';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { initialRoomsData, type Room, availableIcons } from '@/app/lib/data';
import { detectPerson } from '@/ai/flows/detect-person-flow';
import { Fan, PersonStanding, Video, VideoOff, Users } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Loader2 } from 'lucide-react';
import type { ComponentType } from 'react';

const LOCAL_STORAGE_KEY = 'eco-caretaker-rooms';

type StoredDevice = Omit<Device, 'icon'> & { icon: string };
type StoredRoom = Omit<Room, 'devices'> & { devices: StoredDevice[] };

type Device = {
  id: string;
  name: string;
  icon: ComponentType<{ className?: string }>;
  status: 'On' | 'Off';
  energyConsumption: number;
};

export default function SmartFanPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isDetecting, setIsDetecting] = useState(false);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isDetectorOn, setIsDetectorOn] = useState(false);
  const [personCount, setPersonCount] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { toast } = useToast();
  const detectionIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    let savedData: StoredRoom[] = [];
    try {
      const savedDataString = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (savedDataString) {
        savedData = JSON.parse(savedDataString);
      }
    } catch (e) {
      console.error("Failed to parse rooms data from localStorage", e);
    }
    
    const hydratedRooms: Room[] = (savedData.length > 0 ? savedData : initialRoomsData.map(room => ({
        ...room,
        devices: room.devices.map(device => ({
            ...device,
            icon: 'Fan'
        }))
    }))).map(room => ({
      ...room,
      devices: room.devices.map(device => {
        const iconName = device.icon as keyof typeof availableIcons;
        return {
          ...device,
          icon: availableIcons[iconName] as ComponentType<{ className?: string }>,
        };
      }),
    }));
    setRooms(hydratedRooms);
  }, []);
  
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === LOCAL_STORAGE_KEY && e.newValue) {
        try {
          const storedRooms: StoredRoom[] = JSON.parse(e.newValue);
          const hydratedRooms: Room[] = storedRooms.map(room => ({
            ...room,
            devices: room.devices.map(device => ({
              ...device,
              icon: availableIcons[device.icon as keyof typeof availableIcons] as ComponentType<{ className?: string }>,
            })),
          }));
          setRooms(hydratedRooms);
        } catch (error) {
          console.error('Failed to parse updated rooms data', error);
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  useEffect(() => {
    if (rooms.length > 0) {
        try {
            const storableRooms: StoredRoom[] = rooms.map(room => ({
              ...room,
              devices: room.devices.map(device => {
                const iconName = Object.keys(availableIcons).find(
                  key => availableIcons[key as keyof typeof availableIcons] === device.icon
                );
                return {
                  id: device.id,
                  name: device.name,
                  status: device.status,
                  energyConsumption: device.energyConsumption,
                  icon: iconName || 'Fan',
                };
              }),
            }));
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(storableRooms));
        } catch (e) {
            console.error("Failed to save rooms data to localStorage", e);
        }
    }
  }, [rooms]);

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
      detectionIntervalRef.current = setInterval(runDetection, 30000); // every 30 seconds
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
    if (videoRef.current.readyState < 3) {
      console.log('Video not ready for detection');
      return;
    }
    if (isDetecting) {
      console.log('Detection already in progress, skipping.');
      return;
    }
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
  
  const getFanDevices = () => {
    return rooms.flatMap(room => 
      room.devices
        .filter(device => device.icon === availableIcons.Fan)
        .map(device => ({...device, roomName: room.name}))
    );
  }

  return (
    <div className="flex min-h-screen w-full bg-background">
      <AppSidebar />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-8">
        <header>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Smart Fan</h1>
          <p className="text-muted-foreground">
            Automatically turn off fans in empty rooms using your camera.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Camera Control</CardTitle>
            <CardDescription>
              Enable the camera to start detecting people and save energy. The detector runs automatically every 30 seconds.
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

        <Card>
          <CardHeader>
            <CardTitle>Fan Status</CardTitle>
            <CardDescription>
              Overview of all fans in your home.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            {getFanDevices().length > 0 ? getFanDevices().map(device => (
              <Card key={device.id} className="p-4 flex items-center justify-between">
                <div>
                  <p className="font-semibold">{device.name}</p>
                  <p className="text-sm text-muted-foreground">{device.roomName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Fan className={device.status === 'On' ? 'text-primary animate-spin-slow' : 'text-muted-foreground'} />
                  <span className={device.status === 'On' ? 'text-primary font-semibold' : 'text-muted-foreground'}>
                    {device.status}
                  </span>
                </div>
              </Card>
            )) : <p className="text-muted-foreground">No fans found.</p>}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
