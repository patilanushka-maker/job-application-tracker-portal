import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { JobApplication, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateApplicationDto } from './dto/create-application.dto';
import { UpdateApplicationDto } from './dto/update-application.dto';

export interface DeleteApplicationResponse {
  deleted: true;
  id: string;
}

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    dto: CreateApplicationDto,
  ): Promise<JobApplication> {
    const data: Prisma.JobApplicationUncheckedCreateInput = {
      userId,
      companyName: dto.companyName,
      jobTitle: dto.jobTitle,
      ...(dto.location !== undefined ? { location: dto.location } : {}),
      ...(dto.workMode !== undefined ? { workMode: dto.workMode } : {}),
      ...(dto.jobUrl !== undefined ? { jobUrl: dto.jobUrl } : {}),
      ...(dto.salaryRange !== undefined
        ? { salaryRange: dto.salaryRange }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.appliedDate !== undefined
        ? { appliedDate: new Date(dto.appliedDate) }
        : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
    };

    try {
      return await this.prisma.jobApplication.create({ data });
    } catch {
      throw new InternalServerErrorException(
        'Unable to create job application',
      );
    }
  }

  async findAll(userId: string): Promise<JobApplication[]> {
    try {
      return await this.prisma.jobApplication.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });
    } catch {
      throw new InternalServerErrorException(
        'Unable to retrieve job applications',
      );
    }
  }

  async findOne(userId: string, id: string): Promise<JobApplication> {
    try {
      const application = await this.prisma.jobApplication.findFirst({
        where: { id, userId },
      });

      if (!application) {
        throw new NotFoundException('Application not found');
      }

      return application;
    } catch (error: unknown) {
      if (error instanceof HttpException) {
        throw error;
      }

      throw new InternalServerErrorException(
        'Unable to retrieve job application',
      );
    }
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateApplicationDto,
  ): Promise<JobApplication> {
    const data: Prisma.JobApplicationUncheckedUpdateInput = {
      ...(dto.companyName !== undefined
        ? { companyName: dto.companyName }
        : {}),
      ...(dto.jobTitle !== undefined ? { jobTitle: dto.jobTitle } : {}),
      ...(dto.location !== undefined ? { location: dto.location } : {}),
      ...(dto.workMode !== undefined ? { workMode: dto.workMode } : {}),
      ...(dto.jobUrl !== undefined ? { jobUrl: dto.jobUrl } : {}),
      ...(dto.salaryRange !== undefined
        ? { salaryRange: dto.salaryRange }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.appliedDate !== undefined
        ? { appliedDate: new Date(dto.appliedDate) }
        : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
    };

    try {
      const existing = await this.prisma.jobApplication.findFirst({
        where: { id, userId },
        select: { id: true },
      });

      if (!existing) {
        throw new NotFoundException('Application not found');
      }

      return await this.prisma.jobApplication.update({
        where: { id: existing.id },
        data,
      });
    } catch (error: unknown) {
      if (error instanceof HttpException) {
        throw error;
      }

      throw new InternalServerErrorException(
        'Unable to update job application',
      );
    }
  }

  async remove(userId: string, id: string): Promise<DeleteApplicationResponse> {
    try {
      const result = await this.prisma.jobApplication.deleteMany({
        where: { id, userId },
      });

      if (result.count === 0) {
        throw new NotFoundException('Application not found');
      }

      return { deleted: true, id };
    } catch (error: unknown) {
      if (error instanceof HttpException) {
        throw error;
      }

      throw new InternalServerErrorException(
        'Unable to delete job application',
      );
    }
  }
}
