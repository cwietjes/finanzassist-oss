import { NextRequest, NextResponse } from 'next/server';
import { updateDocument } from '../../../../lib/data';
import { DocumentCategory } from '../../../../lib/document-model';
import { auth } from "@/auth";

export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { category } = body;

    if (!category) {
        return NextResponse.json({ error: 'Category is required' }, { status: 400 });
    }

    const updated = await updateDocument(session.user.id, id, { category: category as DocumentCategory });

    if (!updated) {
        return NextResponse.json({ error: 'Document not found or update failed' }, { status: 404 });
    }

    return NextResponse.json(updated);
}
