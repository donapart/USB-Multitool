/**
 * USB Multitool - Job Manager
 * Manages operation queue with status tracking and progress events
 */

import * as vscode from 'vscode';
import { Job, JobStatus, JobProgress, JobParams, JobResult, JobError, OperationType, JobEvent } from './types';
import { StructuredLogger } from './logging/structured-logger';

export class JobManager {
    private jobs: Map<string, Job> = new Map();
    private _onJobEvent = new vscode.EventEmitter<JobEvent>();
    public readonly onJobEvent = this._onJobEvent.event;
    
    private jobCounter = 0;

    constructor(private logger: StructuredLogger) {}

    /**
     * Create a new job and add to queue
     */
    public createJob(type: OperationType, params: JobParams): Job {
        const id = this.generateJobId(type);
        
        const job: Job = {
            id,
            type,
            status: 'queued',
            createdAt: new Date(),
            progress: { percent: 0 },
            params,
            cancellationToken: new AbortController()
        };

        this.jobs.set(id, job);
        
        this.logger.log('info', 'Job', `Job created: ${id}`, {
            jobId: id,
            operation: type,
            deviceId: params.targetDevice?.id
        });

        this.emitEvent('created', job);
        return job;
    }

    /**
     * Start a job
     */
    public startJob(jobId: string): Job | undefined {
        const job = this.jobs.get(jobId);
        if (!job) {
            this.logger.log('error', 'Job', `Job not found: ${jobId}`);
            return undefined;
        }

        if (job.status !== 'queued') {
            this.logger.log('warn', 'Job', `Cannot start job ${jobId}: status is ${job.status}`);
            return job;
        }

        job.status = 'running';
        job.startedAt = new Date();
        
        this.logger.log('info', 'Job', `Job started: ${jobId}`, {
            jobId,
            operation: job.type
        });

        this.emitEvent('started', job);
        return job;
    }

    /**
     * Update job progress
     */
    public updateProgress(jobId: string, progress: Partial<JobProgress>): void {
        const job = this.jobs.get(jobId);
        if (!job || job.status !== 'running') return;

        job.progress = { ...job.progress, ...progress };
        this.emitEvent('progress', job);
    }

    /**
     * Complete a job successfully
     */
    public completeJob(jobId: string, result: JobResult): void {
        const job = this.jobs.get(jobId);
        if (!job) return;

        job.status = 'succeeded';
        job.completedAt = new Date();
        job.result = result;
        job.progress.percent = 100;

        const duration = job.startedAt 
            ? job.completedAt.getTime() - job.startedAt.getTime() 
            : 0;

        this.logger.log('info', 'Job', `Job completed: ${jobId}`, {
            jobId,
            operation: job.type,
            durationMs: duration,
            metadata: { result }
        });

        this.emitEvent('completed', job);
    }

    /**
     * Fail a job
     */
    public failJob(jobId: string, error: JobError): void {
        const job = this.jobs.get(jobId);
        if (!job) return;

        job.status = 'failed';
        job.completedAt = new Date();
        job.error = error;

        this.logger.log('error', 'Job', `Job failed: ${jobId} - ${error.message}`, {
            jobId,
            operation: job.type,
            metadata: { error }
        });

        this.emitEvent('failed', job);
    }

    /**
     * Cancel a running or queued job
     */
    public cancelJob(jobId: string): boolean {
        const job = this.jobs.get(jobId);
        if (!job) return false;

        if (job.status !== 'queued' && job.status !== 'running') {
            return false;
        }

        // Signal cancellation
        job.cancellationToken?.abort();
        
        job.status = 'canceled';
        job.completedAt = new Date();
        job.error = {
            code: 'CANCELED',
            message: 'Operation canceled by user',
            recoverable: true
        };

        this.logger.log('info', 'Job', `Job canceled: ${jobId}`, { jobId });
        this.emitEvent('canceled', job);
        return true;
    }

    /**
     * Get job by ID
     */
    public getJob(jobId: string): Job | undefined {
        return this.jobs.get(jobId);
    }

    /**
     * Get all jobs
     */
    public getAllJobs(): Job[] {
        return Array.from(this.jobs.values());
    }

    /**
     * Get jobs by status
     */
    public getJobsByStatus(status: JobStatus): Job[] {
        return this.getAllJobs().filter(j => j.status === status);
    }

    /**
     * Get running jobs
     */
    public getRunningJobs(): Job[] {
        return this.getJobsByStatus('running');
    }

    /**
     * Get recent jobs (last N)
     */
    public getRecentJobs(limit: number = 50): Job[] {
        return this.getAllJobs()
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .slice(0, limit);
    }

    /**
     * Check if a job is cancelable
     */
    public isCancelable(jobId: string): boolean {
        const job = this.jobs.get(jobId);
        return job?.status === 'queued' || job?.status === 'running';
    }

    /**
     * Clear completed/failed/canceled jobs
     */
    public clearFinishedJobs(): number {
        let cleared = 0;
        for (const [id, job] of this.jobs) {
            if (['succeeded', 'failed', 'canceled'].includes(job.status)) {
                this.jobs.delete(id);
                cleared++;
            }
        }
        return cleared;
    }

    private generateJobId(type: OperationType): string {
        this.jobCounter++;
        const timestamp = Date.now().toString(36);
        return `${type}-${timestamp}-${this.jobCounter}`;
    }

    private emitEvent(type: JobEvent['type'], job: Job): void {
        this._onJobEvent.fire({
            type,
            job: { ...job }, // Clone to prevent mutations
            timestamp: new Date()
        });
    }

    public dispose(): void {
        // Cancel all running jobs
        for (const job of this.getRunningJobs()) {
            this.cancelJob(job.id);
        }
        this._onJobEvent.dispose();
    }
}
