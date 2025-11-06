'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { availableIcons, type Room, type Device } from '@/app/lib/data';

type AddApplianceDialogProps = {
  rooms: Room[];
  onAddAppliance: (appliance: Omit<Device, 'id' | 'status' | 'icon'>, roomId: string, iconName: string) => void;
  children: React.ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const iconNames = Object.keys(availableIcons) as (keyof typeof availableIcons)[];

export function AddApplianceDialog({ rooms, onAddAppliance, children, open, onOpenChange }: AddApplianceDialogProps) {
  const [roomId, setRoomId] = useState<string>('');
  const [deviceName, setDeviceName] = useState('');
  const [energyConsumption, setEnergyConsumption] = useState(0.08);
  const [iconName, setIconName] = useState<string>('Fan');

  const handleSubmit = () => {
    if (roomId && deviceName && energyConsumption > 0 && iconName) {
      onAddAppliance(
        {
          name: deviceName,
          energyConsumption,
        },
        roomId,
        iconName
      );
      // Reset form
      setRoomId('');
      setDeviceName('');
      setEnergyConsumption(0.08);
      setIconName('Fan');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Add New Appliance</DialogTitle>
          <DialogDescription>Enter the details for your new appliance.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="room" className="text-right">
              Room
            </Label>
            <Select onValueChange={setRoomId} value={roomId}>
              <SelectTrigger className="col-span-3">
                <SelectValue placeholder="Select a room" />
              </SelectTrigger>
              <SelectContent>
                {rooms.map(room => (
                  <SelectItem key={room.id} value={room.id}>
                    {room.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="name" className="text-right">
              Appliance Name
            </Label>
            <Input
              id="name"
              value={deviceName}
              onChange={e => setDeviceName(e.target.value)}
              className="col-span-3"
              placeholder="e.g. Ceiling Fan"
            />
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="icon" className="text-right">
              Appliance Type
            </Label>
            <Select onValueChange={setIconName} value={iconName}>
              <SelectTrigger className="col-span-3">
                <SelectValue placeholder="Select a type" />
              </SelectTrigger>
              <SelectContent>
                {iconNames.map(name => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="consumption" className="text-right">
              Consumption
            </Label>
            <Input
              id="consumption"
              type="number"
              value={energyConsumption}
              onChange={e => setEnergyConsumption(parseFloat(e.target.value) || 0)}
              className="col-span-3"
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="submit" onClick={handleSubmit}>
            Add Appliance
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
