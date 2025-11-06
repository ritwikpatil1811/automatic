'use client';

import { useState, useEffect } from 'react';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { initialRoomsData, type Room, type Device, availableIcons } from '@/app/lib/data';
import { DeviceList } from '@/components/dashboard/device-list';
import { AiAssistant } from '@/components/ai/ai-assistant';
import { Bell, PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { AddApplianceDialog } from '@/components/dashboard/add-appliance-dialog';
import type { ComponentType } from 'react';
import { SmartFanControl } from '@/components/dashboard/smart-fan-control';

const LOCAL_STORAGE_KEY = 'eco-caretaker-rooms';

type StoredDevice = Omit<Device, 'icon'> & { icon: string };
type StoredRoom = Omit<Room, 'devices'> & { devices: StoredDevice[] };

export default function DashboardPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isAddApplianceDialogOpen, setIsAddApplianceDialogOpen] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const savedData = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (savedData) {
      try {
        const storedRooms: StoredRoom[] = JSON.parse(savedData);
        const hydratedRooms: Room[] = storedRooms.map(room => ({
          ...room,
          devices: room.devices.map(device => {
            const iconName = device.icon as keyof typeof availableIcons;
            const icon = availableIcons[iconName] || availableIcons.Fan;
            return {
              ...device,
              icon: icon as ComponentType<{ className?: string }>,
            };
          }),
        }));
        setRooms(hydratedRooms);
      } catch (e) {
        console.error("Failed to parse rooms data from localStorage", e);
        setRooms(initialRoomsData);
      }
    } else {
        setRooms(initialRoomsData);
    }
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
              ...device,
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
  
  const handleDeviceToggle = (roomId: string, deviceId: string) => {
    let deviceName = '';
    let roomName = '';
    let newStatus: 'On' | 'Off' = 'Off';

    const updatedRooms = rooms.map((room) => {
      if (room.id === roomId) {
        roomName = room.name;
        return {
          ...room,
          devices: room.devices.map((device) => {
            if (device.id === deviceId) {
              newStatus = device.status === 'On' ? 'Off' : 'On';
              deviceName = device.name;
              return { ...device, status: newStatus };
            }
            return device;
          }),
        };
      }
      return room;
    });

    setRooms(updatedRooms);
    if (deviceName && roomName) {
      toast({
        title: `${deviceName} turned ${newStatus}`,
        description: `The device in the ${roomName} has been updated.`,
      });
    }
  };

  const handleAddAppliance = (appliance: Omit<Device, 'id' | 'status' | 'icon'>, roomId: string, iconName: string) => {
    let roomName = '';
    const newRooms = rooms.map(room => {
        if (room.id === roomId) {
            roomName = room.name;
            const newDevice: Device = {
                ...appliance,
                id: `${roomId}-${appliance.name.toLowerCase().replace(/\s/g, '-')}-${Math.random().toString(36).substring(2, 7)}`,
                status: 'Off',
                icon: availableIcons[iconName as keyof typeof availableIcons] || availableIcons.Fan
            };
            return {
                ...room,
                devices: [...room.devices, newDevice]
            };
        }
        return room;
    });

    setRooms(newRooms);
    
    const addedToRoom = newRooms.find(r => r.id === roomId);
    if (addedToRoom) {
        toast({
            title: "Appliance Added",
            description: `${appliance.name} has been added to the ${addedToRoom.name}.`
        });
    }
    setIsAddApplianceDialogOpen(false);
  };

  const handleDeleteDevice = (roomId: string, deviceId: string) => {
    setRooms(prevRooms => {
      const newRooms = prevRooms.map(room => {
        if (room.id === roomId) {
          const device = room.devices.find(d => d.id === deviceId);
          if (device) {
            toast({
              variant: "destructive",
              title: "Appliance Removed",
              description: `${device.name} has been removed from the ${room.name}.`
            });
          }
          return {
            ...room,
            devices: room.devices.filter(d => d.id !== deviceId)
          };
        }
        return room;
      });
      return newRooms;
    });
  };
  
  const handleNotificationClick = () => {
    toast({
      title: 'No new notifications',
      description: 'You are all caught up!',
    });
  };
    
  return (
    <div className="flex min-h-screen w-full bg-background">
      <AppSidebar />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-8">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Dashboard</h1>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" onClick={handleNotificationClick}>
              <Bell className="h-4 w-4" />
              <span className="sr-only">Notifications</span>
            </Button>
          </div>
        </header>

        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>AI Assistant</CardTitle>
              <CardDescription>Get insights and optimizations.</CardDescription>
            </CardHeader>
            <CardContent>
              <AiAssistant rooms={rooms} />
            </CardContent>
          </Card>
        </div>
        
        <SmartFanControl rooms={rooms} setRooms={setRooms} />

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
                <CardTitle>Appliances</CardTitle>
                <CardDescription>Control appliances in all rooms.</CardDescription>
            </div>
            <AddApplianceDialog
              rooms={rooms}
              onAddAppliance={handleAddAppliance}
              open={isAddApplianceDialogOpen}
              onOpenChange={setIsAddApplianceDialogOpen}
            >
              <Button>
                <PlusCircle className="mr-2" />
                Add Appliance
              </Button>
            </AddApplianceDialog>
          </CardHeader>
          <CardContent className="grid gap-6">
            {rooms.map(room => (
              <div key={room.id}>
                <h3 className="mb-2 text-lg font-semibold">{room.name}</h3>
                <DeviceList room={room} onDeviceToggle={handleDeviceToggle} onDeleteDevice={handleDeleteDevice} />
              </div>
            ))}
          </CardContent>
        </Card>

      </main>
    </div>
  );
}
