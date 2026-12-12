'use client';
import { useParams } from 'next/navigation';
import RecordForm from '@/components/RecordForm';

export default function CreateRecordPage() {
  return <RecordForm zoneId={useParams<{ id: string }>().id} />;
}
