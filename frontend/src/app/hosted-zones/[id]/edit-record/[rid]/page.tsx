'use client';
import { useParams } from 'next/navigation';
import RecordForm from '@/components/RecordForm';

export default function EditRecordPage() {
  const { id, rid } = useParams<{ id: string; rid: string }>();
  return <RecordForm zoneId={id} recordId={rid} />;
}
